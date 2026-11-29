// Account sync for when the app runs as a Claude artifact (claude.use is available).
// The local IndexedDB copy stays the working copy; each set is mirrored to the viewer's
// private documents, with images stored as assets. Elsewhere (GitHub Pages, localhost)
// this is inert and the app works purely on-device.
import { db as local, readable } from './store.js';

const PUSH_DELAY = 2500;

export class Cloud {
  constructor(hooks) {
    this.hooks = hooks; // { status(text), remoteSet(rec), remoteDelete(id), gels(list) }
    this.ready = false;
    this.cloudSets = new Map(); // id -> latest cloud doc body
    this.cloudPhotos = new Map();
    this.keys = {}; // content key -> asset id, so unchanged images are never uploaded twice
    this.timers = new Map();
    this.chain = Promise.resolve();
  }

  async init() {
    const c = window.claude;
    if (!c || !c.use) return false;
    try {
      const [db, user, assets] = await Promise.all([c.use('db'), c.use('user'), c.use('assets')]);
      this.downloads = await c.use('downloads').catch(() => null);
      if (!db || !user || !assets) return false;
      const uid = await user.id();
      if (!uid) return false;
      this.db = db;
      this.assets = assets;
      const root = db.doc(`data/users/${uid}/nailsets`);
      this.setsCol = root.collection('sets');
      this.photosCol = root.collection('photos');
      this.settingsDoc = db.doc(`data/users/${uid}/settings`);
    } catch (_) {
      return false;
    }
    this.keys = (await local.get('kv', 'assetKeys').catch(() => null)) || {};
    this.ready = true;
    this.hooks.status('Syncing…');
    this._subscribe();
    return true;
  }

  // ---------------------------------------------------------------- listening
  _subscribe() {
    let first = true;
    const timer = setTimeout(() => this.hooks.status('Saved on this device'), 10000);
    this.setsCol.onSnapshot(async (snap) => {
      for (const d of snap.docs) this.cloudSets.set(d.id, d.data());
      for (const ch of snap.docChanges()) if (ch.type === 'removed') this.cloudSets.delete(ch.doc.id);
      if (first && !snap.metadata.fromCache) {
        first = false;
        clearTimeout(timer);
        await this._reconcile();
        this.hooks.status('Synced');
        return;
      }
      if (first) return;
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed' || snap.metadata.hasPendingWrites) continue;
        this.chain = this.chain.then(() => this._pullIfNewer(ch.doc.data())).catch(() => {});
      }
    }, () => { clearTimeout(timer); this.hooks.status('Saved on this device'); });

    this.photosCol.onSnapshot((snap) => {
      for (const d of snap.docs) this.cloudPhotos.set(d.id, d.data());
    }, () => {});

    this.settingsDoc.onSnapshot(async (snap) => {
      if (!snap.exists || snap.metadata.hasPendingWrites) return;
      const body = snap.data();
      const localStamp = (await local.get('kv', 'gelsUpdated')) || 0;
      if (Array.isArray(body.gels) && (body.updated || 0) > localStamp) {
        await local.put('kv', body.gels, 'gels');
        await local.put('kv', body.updated, 'gelsUpdated');
        this.hooks.gels(body.gels);
      } else if (localStamp > (body.updated || 0)) {
        this.saveGels(await local.get('kv', 'gels'));
      }
    }, () => {});
  }

  async _reconcile() {
    const locals = await local.all('sets');
    const byId = new Map(locals.map((r) => [r.id, r]));
    for (const [id, body] of this.cloudSets) {
      const mine = byId.get(id);
      if (body.deleted) {
        if (mine && (mine.updated || 0) <= body.updated) this.hooks.remoteDelete(id);
        continue;
      }
      if (!mine || (body.updated || 0) > (mine.updated || 0)) await this._pull(body).catch(() => {});
    }
    for (const r of locals) {
      const body = this.cloudSets.get(r.id);
      if (!body || (r.updated || 0) > (body.updated || 0)) await this.push(r.id).catch(() => {});
    }
    // photos imported while offline
    for (const p of await local.all('photos')) if (!this.cloudPhotos.has(p.id)) await this.pushPhoto(p).catch(() => {});
    const gels = await local.get('kv', 'gels');
    const s = await this.settingsDoc.get().catch(() => null);
    if (gels && gels.length && (!s || !s.exists)) await this.saveGels(gels);
  }

  async _pullIfNewer(body) {
    if (!body || !body.id) return;
    const mine = await local.get('sets', body.id);
    if (body.deleted) {
      if (mine && (mine.updated || 0) <= body.updated) this.hooks.remoteDelete(body.id);
      return;
    }
    if (!mine || (body.updated || 0) > (mine.updated || 0)) await this._pull(body);
  }

  async _blob(id) {
    if (!id) return null;
    const res = await fetch('/_blob/' + id);
    if (!res.ok) return null;
    return withImageType(await res.blob());
  }

  async _pull(body) {
    const hands = {};
    for (const h of ['R', 'L']) {
      hands[h] = [];
      for (const n of (body.design && body.design.hands && body.design.hands[h]) || []) {
        const items = [];
        for (const it of n.items || []) {
          if (it.type === 'art') {
            items.push({ ...it, key: 'art:' + Math.random().toString(36).slice(2) });
            continue;
          }
          const blob = await this._blob(it.asset);
          if (blob) items.push({ ...it, blob, key: 'a:' + it.asset });
          this.keys['a:' + it.asset] = it.asset;
        }
        const layers = [];
        for (const l of n.layers || (n.paint ? [{ paint: n.paint, name: 'Base' }] : [])) {
          if (l.paint) this.keys['a:' + l.paint] = l.paint;
          layers.push({ ...l, paint: await this._blob(l.paint), paintKey: l.paint ? 'a:' + l.paint : null });
        }
        hands[h].push({ layers, active: n.active || 0, finish: n.finish, shape: n.shape || null, items });
      }
    }
    for (const pid of body.board || []) await this.ensurePhoto(pid);
    await this._saveKeys();
    const rec = { ...body, design: { ...body.design, hands }, thumb: await this._blob(body.thumb) };
    delete rec.deleted;
    await local.put('sets', rec);
    this.hooks.remoteSet(rec);
  }

  /** Make sure this phone has a readable copy of a photo, downloading it again if the saved one was lost. */
  async ensurePhoto(id) {
    const mine = await local.get('photos', id);
    if (mine && (await readable(mine.blob))) return mine;
    let body = this.cloudPhotos.get(id);
    if (!body) {
      const s = await this.photosCol.doc(id).get().catch(() => null);
      body = s && s.exists ? s.data() : null;
    }
    if (!body) return mine || null;
    const blob = await this._blob(body.asset);
    if (!blob) return mine || null;
    const rec = { ...(mine || {}), id, blob, w: body.w, h: body.h, created: body.created, asset: body.asset };
    await local.put('photos', rec);
    return rec;
  }

  // ---------------------------------------------------------------- pushing
  /** Upload a blob unless the content key says it is already stored. */
  async _upload(blob, key) {
    if (!blob) return null;
    if (key && this.keys[key]) return this.keys[key];
    const r = await this.assets.upload(blob, { type: blob.type || 'image/png' });
    if (key) this.keys[key] = r.id;
    return r.id;
  }
  _saveKeys() {
    return local.put('kv', this.keys, 'assetKeys').catch(() => {});
  }

  schedulePush(id) {
    if (!this.ready) return;
    clearTimeout(this.timers.get(id));
    this.timers.set(id, setTimeout(() => {
      this.timers.delete(id);
      this.chain = this.chain.then(() => this.push(id)).catch(() => this.hooks.status('Saved on this device'));
    }, PUSH_DELAY));
  }

  async push(id) {
    if (!this.ready) return;
    const rec = await local.get('sets', id);
    if (!rec) return;
    this.hooks.status('Syncing…');
    const hands = {};
    for (const h of ['R', 'L']) {
      hands[h] = [];
      for (const n of rec.design.hands[h]) {
        const items = [];
        for (const it of n.items || []) {
          const { blob, img, key, ...rest } = it;
          items.push(it.type === 'art' ? rest : { ...rest, asset: await this._upload(blob, key) });
        }
        const layers = [];
        for (const l of n.layers || []) {
          const { paint, paintKey, ...meta } = l;
          layers.push({ ...meta, paint: await this._upload(paint, paintKey) });
        }
        hands[h].push({ layers, active: n.active || 0, finish: n.finish || 'glossy', shape: n.shape || null, items });
      }
    }
    for (const pid of rec.board || []) {
      if (!this.cloudPhotos.has(pid)) {
        const p = await local.get('photos', pid);
        if (p) await this.pushPhoto(p);
      }
    }
    const { thumb, design, ...meta } = rec;
    await this._saveKeys();
    const body = { ...meta, design: { shape: design.shape, length: design.length, skin: design.skin || null, hands }, thumb: await this._upload(thumb), deleted: false };
    const before = this.cloudSets.get(id);
    await this.setsCol.doc(id).set(body);
    this.cloudSets.set(id, body);
    if (before) this._collect(assetIds(before), id);
    this.hooks.status('Synced');
  }

  async pushPhoto(p) {
    if (!this.ready || this.cloudPhotos.has(p.id)) return;
    const asset = p.asset || (await this._upload(p.blob));
    const body = { asset, w: p.w, h: p.h, created: p.created || Date.now() };
    await this.photosCol.doc(p.id).set(body);
    this.cloudPhotos.set(p.id, body);
    if (!p.asset) await local.put('photos', { ...p, asset }).catch(() => {});
  }

  async deleteSet(id, photoIdsGone = []) {
    if (!this.ready) return;
    const before = this.cloudSets.get(id);
    const tomb = { id, deleted: true, updated: Date.now() };
    await this.setsCol.doc(id).set(tomb).catch(() => {});
    this.cloudSets.set(id, tomb);
    for (const pid of photoIdsGone) {
      const p = this.cloudPhotos.get(pid);
      this.cloudPhotos.delete(pid);
      await this.photosCol.doc(pid).delete().catch(() => {});
      if (p) this._collect([p.asset], null);
    }
    if (before) this._collect(assetIds(before), id);
  }

  async saveGels(gels) {
    if (!this.ready) return;
    const updated = Date.now();
    await local.put('kv', updated, 'gelsUpdated');
    await this.settingsDoc.set({ gels: gels || [], updated }).catch(() => {});
  }

  /** Delete assets that no set or photo points at any more. */
  async _collect(candidates, exceptSetId) {
    const live = new Set();
    for (const [sid, body] of this.cloudSets) {
      if (body.deleted) continue;
      for (const a of assetIds(body)) live.add(a);
    }
    for (const p of this.cloudPhotos.values()) live.add(p.asset);
    for (const a of candidates) if (a && !live.has(a)) await this.assets.delete(a).catch(() => {});
  }

  /** Save a file through the viewer's download/share sheet when running as an artifact. */
  async save(filename, blob) {
    if (!this.downloads) return false;
    try {
      await this.downloads.save({ filename, data: blob });
      return true;
    } catch (_) {
      return false;
    }
  }
}

function assetIds(body) {
  const out = [];
  if (body.thumb) out.push(body.thumb);
  const hands = (body.design && body.design.hands) || {};
  for (const h of ['R', 'L']) for (const n of hands[h] || []) {
    if (n.paint) out.push(n.paint);
    for (const l of n.layers || []) if (l.paint) out.push(l.paint);
    for (const it of n.items || []) if (it.asset) out.push(it.asset);
  }
  return out;
}

/** Downloads can come back as plain "data" with no picture type, which iPhones and Claude refuse. Work it out from the first bytes. */
export async function withImageType(blob) {
  if (!blob || /^image\//.test(blob.type)) return blob;
  const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const type = b[0] === 0x89 && b[1] === 0x50 ? 'image/png'
    : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg'
      : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif'
        : b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 ? 'image/webp'
          : 'image/jpeg';
  return new Blob([blob], { type });
}
