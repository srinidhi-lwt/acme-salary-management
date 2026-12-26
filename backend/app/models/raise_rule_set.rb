# Applies a rule set to a draft review cycle: the default (for each rating:
# a raise, and what a promotion adds for 8 to 10), what each country changes
# in it, and overrides in order. A country keeps only what it changes, so the
# rest follows the default. An
# override sets only the parts it names (raise, promotion, RSUs, variable
# pay); the rest stay as the lines before it set them. RSUs and variable pay
# are fixed amounts, so only an override for one country can set them.
# Saving adds one batch, its lines as given, and one raise_rules row for
# each country, department and rating whose raise changes. Nothing else
# happens: no pay changes.
class RaiseRuleSet
  Result = Struct.new(:batch, :rules_changed)
  # What a rule sets for each country, department and rating.
  VALUES = RaiseRuleLine::VALUES

  attr_reader :errors, :lines

  # default:    [{ rating_level_id:, raise_percent:, promotion_extra_percent: }, ...]
  # countries:  [{ country_id:, rating_level_id:, raise_percent:, promotion_extra_percent: }, ...]
  # exceptions: [{ rating_level_ids:, country_ids:, department_ids:, raise_percent:, promotion_extra_percent:,
  #                rsu_amount:, variable_pay_amount: }, ...]
  # In a country or an override, a part left out (or blank) means keep.
  def initialize(review_cycle:, user:, default:, exceptions:, countries: [])
    @cycle = review_cycle
    @user = user
    @default = Array(default)
    @countries = Array(countries)
    @exceptions = Array(exceptions)
    @errors = { base: [], default: {}, exceptions: {} }
  end

  def save
    build_lines
    return false unless valid?

    ActiveRecord::Base.transaction do
      @batch.save! # saves its lines too
      rows = changed_tiles.map { |tile, (line, *values)| rule_row(@batch, tile, line, *values) }
      RaiseRule.insert_all!(rows) if rows.any?
      @result = Result.new(@batch, rows.size)
    end
    true
  end

  def result = @result

  def full_messages
    @errors[:base] +
      @errors[:default].map { |score, messages| "Default, rating #{score}: #{messages.join(', ')}" } +
      @errors[:exceptions].map { |index, messages| "Override #{index + 1}: #{messages.join(', ')}" }
  end

  private

  def levels = @levels ||= RatingLevel.by_score.to_a

  def build_lines
    @batch = RaiseRuleBatch.new(review_cycle: @cycle, created_by: @user)
    by_level = @default.index_by { |row| row[:rating_level_id].to_i }
    defaults = levels.map do |level|
      row = by_level[level.id] || {}
      @batch.lines.build(kind: "default", rating_level_ids: [ level.id ], country_ids: [], department_ids: [],
                        **values(row))
    end
    countries = @countries.map do |row|
      @batch.lines.build(kind: "country", rating_level_ids: ids(row[:rating_level_id]), country_ids: ids(row[:country_id]),
                        department_ids: [], **values(row))
    end
    exceptions = @exceptions.map do |row|
      @batch.lines.build(kind: "exception", rating_level_ids: ids(row[:rating_level_ids]),
                        country_ids: ids(row[:country_ids]), department_ids: ids(row[:department_ids]),
                        **values(row))
    end
    @lines = (defaults + countries + exceptions).each.with_index(1) { |line, position| line.position = position }
  end

  def values(row)
    VALUES.to_h { |field| [ field, row[field].presence ] }
  end

  def ids(list) = Array(list).map { |id| Integer(id, exception: false) || id }.uniq

  def valid?
    unless @cycle.draft?
      @errors[:base] << "#{@cycle.name} is already raised: its rules can't change"
      return false
    end
    unknown = @default.map { |row| row[:rating_level_id].to_i } - levels.map(&:id)
    @errors[:base] << "The default names a rating that doesn't exist" if unknown.any?
    exceptions = @lines.select(&:exception?)
    @lines.select(&:default?).zip(levels).each do |line, level|
      @errors[:default][level.score] = line.errors.full_messages unless line.valid?
    end
    @lines.select(&:country?).each do |line|
      next if line.valid?

      name = [ Country.find_by(id: line.country_ids.first)&.name || "Country", "rating #{line.rating_levels.first&.score}" ].join(", ")
      @errors[:base] << "#{name}: #{line.errors.full_messages.join(', ')}"
    end
    exceptions.each_with_index do |line, index|
      @errors[:exceptions][index] = line.errors.full_messages unless line.valid?
    end
    return false if @errors.values.any?(&:present?)
    return false unless extras_come_with_a_raise

    if changed_tiles.empty? && same_lines_as_latest?
      @errors[:base] << "Nothing to apply: these rules are already in force"
      return false
    end
    true
  end

  # Every country, department and rating, with what it gets: each part from
  # the last line that covers it and sets that part. The line kept with it
  # is the last line that covers it at all.
  def tiles
    @tiles ||= begin
      out = {}
      countries = Country.pluck(:id)
      departments = Department.pluck(:id)
      promotable = levels.select(&:promotion_allowed?).map(&:id).to_set
      countries.product(departments, levels.map(&:id)).each do |country_id, department_id, level_id|
        covering = @lines.select { |l| l.covers?(country_id, department_id, level_id) }
        part = ->(field) { covering.reverse_each.find { |l| !l[field].nil? }&.[](field)&.to_d }
        promo = promotable.include?(level_id) ? part[:promotion_extra_percent] : nil
        out[[ country_id, department_id, level_id ]] =
          [ covering.last, part[:raise_percent], promo, part[:rsu_amount] || 0, part[:variable_pay_amount] || 0 ]
      end
      out
    end
  end

  # RSUs and variable pay only come with a raise: a 0% raise adds no pay
  # line for them to sit on.
  def extras_come_with_a_raise
    names = levels.to_h { |level| [ level.id, level.score ] }
    bad = tiles.select { |_, (_, raise, _, rsu, variable)| raise.zero? && (rsu.positive? || variable.positive?) }
    bad.map { |(_, _, level_id), _| names[level_id] }.uniq.sort.each do |score|
      @errors[:base] << "Rating #{score} gets no raise, so it can't get RSUs or variable pay"
    end
    bad.empty?
  end

  def changed_tiles
    @changed_tiles ||= begin
      in_force = RaiseRule.current.where(review_cycle: @cycle)
                          .pluck(:country_id, :department_id, :rating_level_id, *VALUES)
                          .to_h { |c, d, r, *values| [ [ c, d, r ], values.map { |v| v&.to_d } ] }
      tiles.reject { |tile, (_, *values)| in_force[tile] == values }
    end
  end

  def same_lines_as_latest?
    latest = @cycle.raise_rule_batches.newest_first.first
    return false unless latest

    latest.lines.map(&:signature) == @lines.map(&:signature)
  end

  def rule_row(batch, (country_id, department_id, level_id), line, *values)
    { review_cycle_id: @cycle.id, country_id:, department_id:, rating_level_id: level_id, **VALUES.zip(values).to_h,
      raise_rule_batch_id: batch.id, raise_rule_line_id: line.id, created_at: Time.current }
  end
end
