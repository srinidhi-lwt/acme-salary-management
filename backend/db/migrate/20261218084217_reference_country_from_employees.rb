class ReferenceCountryFromEmployees < ActiveRecord::Migration[8.1]
  def up
    add_reference :employees, :country, foreign_key: true

    execute <<~SQL
      UPDATE employees
      SET country_id = (SELECT countries.id FROM countries WHERE countries.code = employees.country_code)
    SQL

    change_column_null :employees, :country_id, false
    remove_index :employees, %i[country_code job_title]
    remove_column :employees, :country_code
    add_index :employees, %i[country_id job_title]
  end

  def down
    add_column :employees, :country_code, :string, limit: 2

    execute <<~SQL
      UPDATE employees
      SET country_code = (SELECT countries.code FROM countries WHERE countries.id = employees.country_id)
    SQL

    change_column_null :employees, :country_code, false
    remove_index :employees, %i[country_id job_title]
    remove_reference :employees, :country, foreign_key: true
    add_index :employees, %i[country_code job_title]
  end
end
