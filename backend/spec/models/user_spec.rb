require "rails_helper"

RSpec.describe User do
  it "needs a name, a role and a valid email" do
    user = described_class.new(email: "not-an-email")

    expect(user).not_to be_valid
    expect(user.errors.attribute_names).to include(:name, :role, :email)
  end

  it "tidies the email so the same person can't be added twice" do
    create(:user, email: "meera.iyer@acme.example")
    twin = described_class.new(name: "Meera Iyer", role: "HR Manager", email: "  Meera.Iyer@ACME.example ")

    expect(twin.email).to eq("meera.iyer@acme.example")
    expect(twin).not_to be_valid
  end
end
