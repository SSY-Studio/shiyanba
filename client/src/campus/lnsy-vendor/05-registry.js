/* ======================= 部件注册表（场区 → 分组 → 部件） ======================= */
const PARTS = new Map();
const ROOT_IDS = [];
const STATE = { globalOpacity: 1, selectedId: null, focusMatKey: null, night: 0 };
const BASE_MATS = new Set();
const OV_MESHES = new Set();

/**
 * registerPart({id, name, category, parent, material, craft, desc, basis, object, view})
 *  - object 缺省时自动创建 Group；对象会挂到父部件对象下（场景层级 = 部件树），隐藏父即隐藏子
 *  - material 可为材质 key 数组；缺省时由网格材质自动汇总
 */
function registerPart(def) {
  if (PARTS.has(def.id)) throw new Error('重复部件 id: ' + def.id);
  const parent = def.parent ? PARTS.get(def.parent) : null;
  if (def.parent && !parent) throw new Error('父部件不存在: ' + def.parent);
  const object = def.object || new THREE.Group();
  object.userData.isPartRoot = true;
  object.userData.partId = def.id;
  if (!object.parent) (parent ? parent.object : modelRoot).add(object);
  const part = {
    id: def.id, name: def.name, category: def.category || (parent ? '部件' : '场区'),
    parent: def.parent || null, materialKeys: def.material || null, craft: def.craft || '', desc: def.desc || '',
    basis: def.basis || (parent ? null : BASIS.STD), object, children: [], visible: true, opacity: 1, view: def.view || null,
  };
  PARTS.set(def.id, part);
  if (parent) parent.children.push(def.id); else ROOT_IDS.push(def.id);
  object.traverse(o => {
    if (o.userData.fx) return;
    if (o.isMesh) {
      o.userData.partId = def.id;
      if (!o.userData.baseMat) {
        if (Array.isArray(o.material)) throw new Error('不支持多材质网格');
        o.userData.baseMat = o.material; BASE_MATS.add(o.material);
      }
    }
  });
  return part;
}
function partBasis(p) { while (p && !p.basis) p = PARTS.get(p.parent); return p ? p.basis : BASIS.STD; }
function partMaterialKeys(p) {
  if (p.materialKeys) return p.materialKeys;
  const s = new Set(); p.object.traverse(o => { if (o.isMesh && o.userData.baseMat) s.add(o.userData.baseMat.userData.key); });
  return [...s];
}
function ancestors(id) { const a = []; let p = PARTS.get(id); while (p && p.parent) { p = PARTS.get(p.parent); a.push(p); } return a; }
function isUnder(partId, ancestorId) { let p = PARTS.get(partId); while (p) { if (p.id === ancestorId) return true; p = PARTS.get(p.parent); } return false; }
function descendants(id, out = []) { const p = PARTS.get(id); for (const c of p.children) { out.push(c); descendants(c, out); } return out; }
function partPath(id) { return [...ancestors(id).reverse(), PARTS.get(id)].map(p => p.name).join(' › '); }
function chainOpacity(part) { let o = 1; for (let p = part; p; p = PARTS.get(p.parent)) o *= p.opacity; return o; }

/* —— 材质状态：共享基材质只承担“全局透明度”；高亮/单部件透明度/材质聚焦用逐网格克隆覆盖 —— */
function applyGlobalOpacity() {
  const g = STATE.globalOpacity;
  for (const m of BASE_MATS) {
    const o = m.userData.orig;
    m.opacity = o.opacity * g;
    const tr = o.transparent || g < 0.999;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.depthWrite = g < 0.999 ? false : o.depthWrite;
  }
  refreshAllMeshes();
}
function refreshAllMeshes() { modelRoot.traverse(o => { if (o.isMesh && o.userData.baseMat) refreshMesh(o); }); }
function refreshPartMeshes(id) { PARTS.get(id).object.traverse(o => { if (o.isMesh && o.userData.baseMat) refreshMesh(o); }); }
function refreshMesh(mesh) {
  const part = PARTS.get(mesh.userData.partId), base = mesh.userData.baseMat;
  const sel = !!(STATE.selectedId && isUnder(part.id, STATE.selectedId));
  const po = chainOpacity(part);
  let dim = false, fhl = false;
  if (STATE.focusMatKey) { if (base.userData.key === STATE.focusMatKey) fhl = true; else dim = true; }
  const need = sel || po < 0.999 || dim || fhl;
  if (!need) {
    if (mesh.material !== base) { mesh.userData.ovMat.dispose(); mesh.userData.ovMat = null; mesh.material = base; }
    OV_MESHES.delete(mesh); return;
  }
  let ov = mesh.userData.ovMat;
  if (!ov) { ov = base.clone(); ov.onBeforeCompile = base.onBeforeCompile; ov.customProgramCacheKey = base.customProgramCacheKey; mesh.userData.ovMat = ov; }
  mesh.userData.ovState = { sel, po, dim, fhl };
  syncOv(mesh);
  mesh.material = ov; OV_MESHES.add(mesh);
}
const HL_SEL = new THREE.Color(0x2f7dff), HL_MAT = new THREE.Color(0xff9a1f);
function syncOv(mesh) {
  const base = mesh.userData.baseMat, ov = mesh.userData.ovMat, s = mesh.userData.ovState, o = base.userData.orig;
  const op = o.opacity * STATE.globalOpacity * s.po * (s.dim ? 0.12 : 1);
  ov.opacity = op;
  const tr = o.transparent || op < 0.999;
  if (ov.transparent !== tr) { ov.transparent = tr; ov.needsUpdate = true; }
  ov.depthWrite = op < 0.999 ? false : o.depthWrite;
  if (ov.emissive) {
    if (s.sel || s.fhl) { ov.emissive.copy(s.sel ? HL_SEL : HL_MAT); ov.emissiveIntensity = Math.max(0.55, base.emissiveIntensity || 0); }
    else { ov.emissive.copy(base.emissive); ov.emissiveIntensity = base.emissiveIntensity; }
  }
  if (ov.color && s.sel && !ov.emissive) ov.color.copy(HL_SEL);
}
function syncAllOv() { for (const m of OV_MESHES) syncOv(m); }

/* —— 显示/隐藏/隔离 —— */
const isolationHidden = [];
function setPartVisible(id, v) { const p = PARTS.get(id); p.visible = v; p.object.visible = v; markShadowDirty(); }
function showAll() {
  for (const p of PARTS.values()) { p.visible = true; p.object.visible = true; }
  while (isolationHidden.length) isolationHidden.pop().visible = true;
  markShadowDirty();
}
function isolatePart(id) {
  showAll();
  const keep = new Set([id, ...descendants(id), ...ancestors(id).map(p => p.id)]);
  for (const p of PARTS.values()) if (!keep.has(p.id)) { p.visible = false; p.object.visible = false; }
  for (const a of ancestors(id)) for (const ch of a.object.children) {
    if (!ch.userData.isPartRoot && ch.visible) { ch.visible = false; isolationHidden.push(ch); }
  }
  markShadowDirty();
}
function effectivelyVisible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
