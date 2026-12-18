require "rails_helper"

RSpec.describe ExitEvent do
  let(:employee) { create(:employee) }
  let(:exit) { create(:exit_event, employee:) }

  describe "rules" do
    it "needs a last working day on a recorded exit, and nothing to cancel" do
      expect(build(:exit_event, last_working_day: nil)).not_to be_valid
      expect(build(:exit_event, cancels: exit)).not_to be_valid
    end

    it "needs a cancellation to point to a recorded exit of the same person" do
      expect(build(:exit_event, :cancelled, employee:, cancels: exit)).to be_valid
      expect(build(:exit_event, :cancelled, cancels: exit)).not_to be_valid
      cancellation = create(:exit_event, :cancelled, employee:, cancels: exit)
      expect(build(:exit_event, :cancelled, employee:, cancels: cancellation)).not_to be_valid
    end
  end

  describe "only ever added" do
    it "refuses to change or delete a saved row" do
      expect { exit.update(note: "changed") }.to raise_error(ActiveRecord::ReadOnlyRecord)
      expect { exit.destroy }.to raise_error(ActiveRecord::ReadOnlyRecord)
    end

    it "is enforced by the database too" do
      exit
      expect { described_class.update_all(note: "changed") }.to raise_error(ActiveRecord::StatementInvalid, /cannot be changed/)
      expect { described_class.delete_all }.to raise_error(ActiveRecord::StatementInvalid, /cannot be deleted/)
    end

    it "lets the database refuse a cancellation of something that isn't a recorded exit" do
      other = create(:exit_event)
      cancellation = build(:exit_event, :cancelled, employee:, cancels: other)

      expect { cancellation.save!(validate: false) }.to raise_error(ActiveRecord::StatementInvalid, /same person/)
    end

    it "lets an exit be cancelled only once" do
      create(:exit_event, :cancelled, employee:, cancels: exit)
      twice = build(:exit_event, :cancelled, employee:, cancels: exit)

      expect { twice.save!(validate: false) }.to raise_error(ActiveRecord::RecordNotUnique)
    end
  end

  describe "the current exit (database view)" do
    it "is the recorded exit that no row cancels" do
      exit
      expect(CurrentExit.find_by(employee:).exit_event_id).to eq(exit.id)

      create(:exit_event, :cancelled, employee:, cancels: exit)
      expect(CurrentExit.find_by(employee:)).to be_nil

      again = create(:exit_event, employee:, last_working_day: Date.new(2027, 3, 31))
      expect(CurrentExit.find_by(employee:)).to have_attributes(exit_event_id: again.id, last_working_day: Date.new(2027, 3, 31))
    end
  end
end
