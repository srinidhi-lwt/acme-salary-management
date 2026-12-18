class CreateSalaryHistories < ActiveRecord::Migration[8.1]
  REASONS = %w[joining annual_raise promotion adjustment correction].freeze

  def change
    create_table :salary_histories do |t|
      t.references :employee, null: false, foreign_key: true, index: false
      # Country and currency are kept on each line, as they were when the
      # line was saved, so history stays right if the person moves country.
      t.references :country, null: false, foreign_key: true
      t.references :job_title, null: false, foreign_key: true
      # Yearly gross salary in whole units of the local currency.
      t.integer :annual_salary, null: false
      t.string :currency, null: false, limit: 3
      t.date :added_on, null: false
      t.date :edited_on
      t.boolean :is_current, null: false, default: false
      t.string :reason, null: false
      t.text :note

      t.timestamps
    end

    add_index :salary_histories, %i[employee_id added_on]
    # The database itself refuses a second current line for one person.
    add_index :salary_histories, :employee_id, unique: true, where: "is_current",
              name: "index_salary_histories_one_current_per_employee"
    # Insights read only current lines, grouped by country and job title.
    add_index :salary_histories, %i[country_id job_title_id annual_salary], where: "is_current",
              name: "index_salary_histories_current_for_insights"
    add_index :salary_histories, %i[reason added_on]

    add_check_constraint :salary_histories, "annual_salary > 0", name: "annual_salary_positive"
    add_check_constraint :salary_histories, "reason IN (#{REASONS.map { |r| "'#{r}'" }.join(', ')})",
                         name: "reason_allowed"
    # A current line has no edited-on date; a replaced line always has one.
    add_check_constraint :salary_histories,
                         "(is_current AND edited_on IS NULL) OR (NOT is_current AND edited_on IS NOT NULL)",
                         name: "edited_on_matches_is_current"
  end
end
