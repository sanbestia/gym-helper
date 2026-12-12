# Research: sync and storage for a tiny single-user app

Question (user, 2026-12-10): how do small projects with a very small database (one user, phone + PC, offline-first PWA, ~10k rows) keep the data in sync, and where can the database live for free?

Already known (earlier in the session): GitHub private repo as data store, Cloudflare D1 + Worker, Turso, Firestore, Neon, MongoDB Atlas (pauses after 30 days), Supabase (pauses after 7 days).

Files:
- [sources.md](sources.md): every source, with verdict and key points
- [storage-options.md](storage-options.md): where the data can live
- [sync-approaches.md](sync-approaches.md): how the devices stay in sync

## Decision (2026-12-12)
The owner chose Cloudflare D1 behind one Worker, with Cloudflare Access for the login, so other people can use the app later. This replaces the GitHub data repo recommended above. Design: `docs/design/sync.md`. New sources are at the end of `sources.md`.
