# Sync approaches

## Local-first as the base pattern
The device copy (IndexedDB in a PWA) is the primary data; a remote only syncs and backs up (Ink & Switch). This matches the design so far.

## Ways to sync found
1. **File in user-owned cloud storage** (Google Drive appDataFolder, Dropbox, remoteStorage): the app reads/writes a JSON file with ETags; merge per record, last-write-wins (drivestash does exactly this). No server of our own; login with OAuth.
2. **Sync protocol of a database pair** (PouchDB in the browser + CouchDB/Cloudant): replication is built in, conflicts are tracked per document. Needs a CouchDB host.
3. **Sync engines** (PowerSync, ElectricSQL): a server DB is mirrored into a local SQLite. Built for larger apps; free terms unclear, PowerSync free projects reportedly deactivated after 1 week idle.
4. **File sync between devices** (Syncthing): no cloud at all, but a browser PWA cannot read the synced files by itself; it would need a native app. Android client has 2026 reliability reports.
5. **CRDT libraries** (Automerge, Yjs): merge without conflicts; useful for many editors at once, more than one person needs.

## Seen in similar gym trackers
- openGym: JSON files + merge of two devices (same idea as the GitHub plan).
- Dropbox/Drive based apps: own cache in IndexedDB, own offline queue, sync with list + cursor or ETag, per-record last-write-wins.

## Conclusion
For one person, a hand-written "pull, merge per record (newest wins, tombstones for deletes), push with a version check" loop is the common pattern (drivestash, openGym, Dropbox/Drive apps). Built-in sync (Firestore cache, PouchDB replication, Turso push/pull) saves code but adds library weight or vendor risk.
