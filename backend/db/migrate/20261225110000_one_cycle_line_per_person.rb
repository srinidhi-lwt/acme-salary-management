# A cycle adds at most one pay line per person: the database refuses a
# second, so two publishes at the same moment can't give anyone two raises.
class OneCycleLinePerPerson < ActiveRecord::Migration[8.1]
  def change
    add_index :salary_histories, %i[employee_id review_cycle_id], unique: true,
                                                                   where: "review_cycle_id IS NOT NULL",
                                                                   name: "index_salary_histories_one_per_cycle"
  end
end
