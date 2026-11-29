package store

// migrations are applied in order by go-kit's sqlitex; PRAGMA user_version
// records how many ran. Never edit a released migration: append a new one.
var migrations = []string{schemaV1, schemaV2}
