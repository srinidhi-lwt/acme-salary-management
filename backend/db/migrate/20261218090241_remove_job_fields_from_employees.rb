# Department and job title now come from the employee's current salary
# history line (a job title belongs to one department), so they are no
# longer stored on the employee and can never disagree with it.
class RemoveJobFieldsFromEmployees < ActiveRecord::Migration[8.1]
  def up
    remove_index :employees, %i[country_id job_title]
    remove_index :employees, :department
    remove_column :employees, :department
    remove_column :employees, :job_title
  end

  def down
    add_column :employees, :department, :string
    add_column :employees, :job_title, :string

    execute <<~SQL
      UPDATE employees SET
        job_title = (SELECT job_titles.title FROM salary_histories
                     JOIN job_titles ON job_titles.id = salary_histories.job_title_id
                     WHERE salary_histories.employee_id = employees.id AND salary_histories.is_current),
        department = (SELECT departments.name FROM salary_histories
                      JOIN job_titles ON job_titles.id = salary_histories.job_title_id
                      JOIN departments ON departments.id = job_titles.department_id
                      WHERE salary_histories.employee_id = employees.id AND salary_histories.is_current)
    SQL

    add_index :employees, :department
    add_index :employees, %i[country_id job_title]
  end
end
