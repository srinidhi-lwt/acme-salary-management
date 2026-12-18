# The people who use the app: today the HR team who record pay changes,
# so every salary history line can say who recorded it. There is no
# sign-in yet; when it comes, it signs in these users.
class CreateUsers < ActiveRecord::Migration[8.1]
  def change
    create_table :users do |t|
      t.string :name, null: false
      t.string :email, null: false
      t.string :role, null: false

      t.timestamps
    end

    add_index :users, :email, unique: true
  end
end
