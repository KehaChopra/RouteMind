import { parseCoordinates } from "./validation.mjs"

// D6 Locations: the current location each driver shares from the driver view (DFD 5 Track Deliveries).
export function createDriverLocationsTable(db) {
  db.exec(`
    CREATE TABLE driver_locations (
      id INTEGER PRIMARY KEY,
      driverId TEXT NOT NULL,
      recordedAt TEXT NOT NULL,
      longitude REAL NOT NULL,
      latitude REAL NOT NULL
    ) STRICT;
    CREATE INDEX driver_locations_driver ON driver_locations (driverId, id DESC);
  `)
}

export function prepareDriverLocations(db) {
  const insert = db.prepare("INSERT INTO driver_locations (driverId, recordedAt, longitude, latitude) VALUES (?, ?, ?, ?) RETURNING *")
  const latest = db.prepare("SELECT * FROM driver_locations WHERE driverId = ? ORDER BY id DESC LIMIT 1")
  const all = db.prepare(`
    SELECT * FROM driver_locations WHERE id IN (SELECT MAX(id) FROM driver_locations GROUP BY driverId)
  `)
  const toLocation = (row) => row ? { driverId: row.driverId, recordedAt: row.recordedAt, coordinates: [row.longitude, row.latitude] } : null
  return {
    record: (driverId, coordinates) => {
      const point = parseCoordinates(coordinates)
      if (!point) return null
      return toLocation(insert.get(driverId, new Date().toISOString(), point[0], point[1]))
    },
    latest: (driverId) => toLocation(latest.get(driverId)),
    all: () => all.all().map(toLocation),
  }
}
