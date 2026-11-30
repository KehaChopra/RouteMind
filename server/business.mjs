// D1 Users/Businesses: the business profile and the cost rules used for plan metrics (DFD 4.7).
export function createBusinessTable(db) {
  db.exec(`
    CREATE TABLE businesses (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      contactName TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      depotAddress TEXT NOT NULL,
      currency TEXT NOT NULL,
      costPerKm REAL NOT NULL,
      costPerHour REAL NOT NULL,
      updatedAt TEXT
    ) STRICT;
    INSERT INTO businesses (id, name, contactName, phone, email, depotAddress, currency, costPerKm, costPerHour)
    VALUES (1, '', '', '', '', '', 'INR', 0, 0);
  `)
}

const text = (value, max) => typeof value === "string" && value.length <= max

export function validateBusiness(input) {
  if (!input || typeof input !== "object") return "Business details are required."
  const { name, contactName, phone, email, depotAddress, currency, costPerKm, costPerHour } = input
  if (!text(name, 120) || !name.trim()) return "Enter a business name of up to 120 characters."
  if (!text(contactName, 120)) return "Enter a contact name of up to 120 characters."
  if (!text(phone, 40)) return "Enter a phone number of up to 40 characters."
  if (!text(email, 160) || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return "Enter a valid email address."
  if (!text(depotAddress, 300)) return "Enter a depot address of up to 300 characters."
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return "Enter a three-letter currency code."
  if (![costPerKm, costPerHour].every((value) => Number.isFinite(value) && value >= 0 && value <= 100000)) {
    return "Enter cost rates of zero or more."
  }
  return null
}

export function prepareBusiness(db) {
  const read = db.prepare("SELECT * FROM businesses WHERE id = 1")
  const write = db.prepare(`
    UPDATE businesses SET name = ?, contactName = ?, phone = ?, email = ?, depotAddress = ?,
      currency = ?, costPerKm = ?, costPerHour = ?, updatedAt = ?
    WHERE id = 1 RETURNING *
  `)
  const toBusiness = ({ id: _id, ...row }) => ({ ...row })
  return {
    get: () => toBusiness(read.get()),
    update: (input) => toBusiness(write.get(
      input.name.trim(), input.contactName.trim(), input.phone.trim(), input.email.trim(), input.depotAddress.trim(),
      input.currency, input.costPerKm, input.costPerHour, new Date().toISOString(),
    )),
  }
}

// DFD 4.7: distance, duration and estimated cost from the business's cost rules.
export function planMetrics(plan, business) {
  const distanceKm = Number(plan.routes.reduce((sum, route) => sum + route.distanceKm, 0).toFixed(3))
  const durationMinutes = plan.routes.reduce((sum, route) => sum + route.durationMinutes, 0)
  const assigned = plan.orderCount - plan.unassigned.length
  return {
    distanceKm,
    durationMinutes,
    assigned,
    unassigned: plan.unassigned.length,
    estimatedCost: Number((distanceKm * business.costPerKm + durationMinutes / 60 * business.costPerHour).toFixed(2)),
    currency: business.currency,
  }
}
