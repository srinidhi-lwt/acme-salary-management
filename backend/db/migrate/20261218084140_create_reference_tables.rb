class CreateReferenceTables < ActiveRecord::Migration[8.1]
  def change
    create_table :countries do |t|
      t.string :code, null: false, limit: 2
      t.string :name, null: false
      t.string :currency, null: false, limit: 3
      t.timestamps
    end
    add_index :countries, :code, unique: true
    add_index :countries, :name, unique: true

    create_table :departments do |t|
      t.string :name, null: false
      t.timestamps
    end
    add_index :departments, :name, unique: true

    create_table :job_titles do |t|
      t.references :department, null: false, foreign_key: true
      t.string :title, null: false
      # Position in the department's promotion path: 1 is the most junior.
      t.integer :level, null: false
      t.timestamps
    end
    add_index :job_titles, :title, unique: true
    add_index :job_titles, %i[department_id level], unique: true
  end
end
