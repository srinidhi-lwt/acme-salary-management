class CreateEmployees < ActiveRecord::Migration[8.1]
  def change
    create_table :employees do |t|
      t.string :full_name, null: false
      t.string :email, null: false
      t.string :department, null: false
      t.string :job_title, null: false
      t.string :country_code, null: false, limit: 2
      t.string :employment_type, null: false
      t.date :joined_on, null: false
      t.date :exited_on

      t.timestamps
    end

    add_index :employees, :email, unique: true
    add_index :employees, %i[country_code job_title]
    add_index :employees, :department
    add_index :employees, :exited_on
  end
end
