# A rule set can hold what one country changes in the default: a third kind
# of line, between the default and the overrides.
class LetACountryChangeTheDefault < ActiveRecord::Migration[8.1]
  def up = allow("default", "country", "exception")
  def down = allow("default", "exception")

  private

  def allow(*kinds)
    remove_check_constraint :raise_rule_lines, name: "raise_rule_line_kind_allowed"
    add_check_constraint :raise_rule_lines, "kind IN (#{kinds.map { |k| connection.quote(k) }.join(', ')})",
                         name: "raise_rule_line_kind_allowed"
  end
end
