# Applies a rule set to a draft review cycle: the default (a raise for each
# rating, what a promotion adds for 8 to 10, and the year-end bonus and RSU
# grant as a percent of salary) and exceptions in order.
# Saving adds one batch, its lines as given, and one raise_rules row for
# each country, department and rating whose raise changes. Nothing else
# happens: no pay changes.
class RaiseRuleSet
  Result = Struct.new(:batch, :rules_changed)
  # What a line and a rule set for each country, department and rating.
  VALUES = %i[raise_percent promotion_extra_percent bonus_percent rsu_percent].freeze

  attr_reader :errors, :lines

  # default:    [{ rating_level_id:, raise_percent:, promotion_extra_percent:, bonus_percent:, rsu_percent: }, ...]
  # exceptions: [{ rating_level_ids:, country_ids:, department_ids:, raise_percent:, promotion_extra_percent:,
  #                bonus_percent:, rsu_percent: }, ...]
  # A bonus or RSU percent left out means none (0).
  def initialize(review_cycle:, user:, default:, exceptions:)
    @cycle = review_cycle
    @user = user
    @default = Array(default)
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
      @errors[:exceptions].map { |index, messages| "Rule override #{index + 1}: #{messages.join(', ')}" }
  end

  private

  def levels = @levels ||= RatingLevel.by_score.to_a

  def build_lines
    @batch = RaiseRuleBatch.new(review_cycle: @cycle, created_by: @user)
    by_level = @default.index_by { |row| row[:rating_level_id].to_i }
    defaults = levels.map do |level|
      row = by_level[level.id] || {}
      @batch.lines.build(kind: "default", rating_level_ids: [ level.id ], country_ids: [], department_ids: [],
                        **percents(row))
    end
    exceptions = @exceptions.map do |row|
      @batch.lines.build(kind: "exception", rating_level_ids: ids(row[:rating_level_ids]),
                        country_ids: ids(row[:country_ids]), department_ids: ids(row[:department_ids]),
                        **percents(row))
    end
    @lines = (defaults + exceptions).each.with_index(1) { |line, position| line.position = position }
  end

  def percents(row)
    { raise_percent: row[:raise_percent], promotion_extra_percent: row[:promotion_extra_percent],
      bonus_percent: row.fetch(:bonus_percent, 0), rsu_percent: row.fetch(:rsu_percent, 0) }
  end

  def ids(list) = Array(list).map { |id| Integer(id, exception: false) || id }.uniq

  def valid?
    unless @cycle.draft?
      @errors[:base] << "#{@cycle.name} is already raised: its rules can't change"
      return false
    end
    unknown = @default.map { |row| row[:rating_level_id].to_i } - levels.map(&:id)
    @errors[:base] << "The default names a rating that doesn't exist" if unknown.any?
    defaults, exceptions = @lines.partition(&:default?)
    defaults.zip(levels).each do |line, level|
      @errors[:default][level.score] = line.errors.full_messages unless line.valid?
    end
    exceptions.each_with_index do |line, index|
      @errors[:exceptions][index] = line.errors.full_messages unless line.valid?
    end
    return false if @errors.values.any?(&:present?)

    if changed_tiles.empty? && same_lines_as_latest?
      @errors[:base] << "Nothing to apply: these rules are already in force"
      return false
    end
    true
  end

  # Every country, department and rating, with the line that sets it: the
  # last line that covers it.
  def tiles
    @tiles ||= begin
      out = {}
      countries = Country.pluck(:id)
      departments = Department.pluck(:id)
      promotable = levels.select(&:promotion_allowed?).map(&:id).to_set
      countries.product(departments, levels.map(&:id)).each do |country_id, department_id, level_id|
        line = @lines.reverse_each.find { |l| l.covers?(country_id, department_id, level_id) }
        promo = promotable.include?(level_id) ? line.promotion_extra_percent : nil
        out[[ country_id, department_id, level_id ]] =
          [ line, line.raise_percent.to_d, promo&.to_d, line.bonus_percent.to_d, line.rsu_percent.to_d ]
      end
      out
    end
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

    signature = lambda do |l|
      [ l.kind, l.rating_level_ids, l.country_ids.sort, l.department_ids.sort ] + VALUES.map { |v| l[v]&.to_d }
    end
    latest.lines.map(&signature) == @lines.map(&signature)
  end

  def rule_row(batch, (country_id, department_id, level_id), line, *values)
    { review_cycle_id: @cycle.id, country_id:, department_id:, rating_level_id: level_id, **VALUES.zip(values).to_h,
      raise_rule_batch_id: batch.id, raise_rule_line_id: line.id, created_at: Time.current }
  end
end
