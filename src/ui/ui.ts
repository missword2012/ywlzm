import { applyAudioSettings, audio, buzz } from '../audio/audio';
import { ZONES } from '../core/data';
import { fmt } from '../core/format';
import { describeMods, GOLD_PLUS_CAP, ITEM_BY_ID, itemMods, ITEMS, MAX_CHARM_SLOTS, MAX_PLUS, SLOT_LABEL, type Item } from '../core/items';
import { dropSources, dropTable, itemDropRates } from '../core/drops';
import { subRange } from '../core/encounter';
import { blockAt, BLOCKS_X, BLOCKS_Y, isGatePair, LAIR, linked } from '../core/world';
import { HARD_DROP_PLUS, type BattleSummary, type Run } from '../core/run';
import {
  buyUpgrade,
  CHARACTER_BY_ID,
  CHARACTERS,
  HARD_LEVEL_MULT,
  isCharacterUnlocked,
  isHardUnlocked,
  UPGRADES,
  upgradeCost,
} from '../core/meta';
import { exportMeta, hardPearlCount, importMeta, pearlCount, saveMeta, type MetaSave } from '../core/save';
import {
  emptyAlloc,
  PRESET_LABEL,
  splitByPreset,
  STAT_KEYS,
  STAT_LABEL,
  type Alloc,
  type Preset,
  type StatKey,
} from '../core/stats';
import { state } from '../state';

// DOM overlay UI. Panels sit over the canvas inside #ui; while one is open, the map ignores input.

const root = (): HTMLElement => document.getElementById('ui')!;

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

function button(text: string, onClick: () => void, cls = 'btn'): HTMLButtonElement {
  const b = h('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    audio.sfx('click');
    onClick();
  });
  return b;
}

function icon(key: string, cls = 'icon'): HTMLImageElement {
  const img = h('img', cls);
  img.src = state.icons[key] ?? '';
  img.alt = '';
  return img;
}

export const isModalOpen = (): boolean => root().querySelector('.backdrop') !== null;

function openModal(build: (panel: HTMLElement, close: () => void) => void, extraCls = ''): void {
  const backdrop = h('div', 'backdrop');
  const panel = h('div', `panel ${extraCls}`.trim());
  backdrop.append(panel);
  root().append(backdrop);
  build(panel, () => backdrop.remove());
}

function pearlRow(meta: MetaSave, highlight: number | null = null, hard = false): HTMLElement {
  const row = h('div', `pearls${hard ? ' hard' : ''}`);
  const owned = hard ? meta.hardPearls : meta.pearls;
  ZONES.forEach((z, i) => {
    const img = icon(owned[i] ? `pearl_${i}` : 'pearl_empty', 'pearl');
    img.title = owned[i] ? `${z.boss.pearlName}${hard ? '（困难）' : ''}` : '？？？';
    if (i === highlight) img.classList.add('new');
    row.append(img);
  });
  return row;
}

// ---------- Title ----------

export interface TitleHandlers {
  onStart: () => void;
  /** Character or mode changed (the scene redraws its sprites). */
  onChange: () => void;
  /** A save was imported: rebuild the whole title. */
  onReload: () => void;
}

export function showTitle(meta: MetaSave, handlers: TitleHandlers): () => void {
  const el = h('div', 'title-screen');
  root().append(el);

  const render = () => {
    el.replaceChildren();
    el.append(h('div', 'logo', '圆我龙珠梦'), h('div', 'subtitle', '收集六颗宝珠，圆一个小小的梦'));
    el.append(pearlRow(meta));
    if (isHardUnlocked(meta)) el.append(pearlRow(meta, null, true));
    if (pearlCount(meta) === ZONES.length && hardPearlCount(meta) === ZONES.length) {
      el.append(h('div', 'dream', '✨ 困难宝珠也集齐了，你是真正的圆梦勇者！✨'));
    } else if (pearlCount(meta) === ZONES.length) el.append(h('div', 'dream', '✨ 梦想成真！困难模式已开启 ✨'));

    const card = h('div', 'title-card');
    // characters
    const chars = h('div', 'chars');
    for (const c of CHARACTERS) {
      const unlocked = isCharacterUnlocked(meta, c.id);
      const b = h('button', `char${meta.character === c.id ? ' active' : ''}${unlocked ? '' : ' locked'}`);
      b.type = 'button';
      b.append(icon(heroTexKey(c.id), 'char-icon'), h('span', 'char-name', unlocked ? c.name : `🔒${c.unlockPearls}颗`));
      b.title = unlocked ? c.blurb : `收集 ${c.unlockPearls} 颗宝珠解锁`;
      b.addEventListener('click', () => {
        if (!unlocked) return;
        meta.character = c.id;
        saveMeta(meta);
        render();
        handlers.onChange();
      });
      chars.append(b);
    }
    card.append(chars, h('div', 'char-blurb', CHARACTER_BY_ID[meta.character].blurb));

    // mode
    if (isHardUnlocked(meta)) {
      const modes = h('div', 'tabs');
      for (const [hard, label] of [[false, '普通模式'], [true, '困难模式']] as const) {
        const b = button(label, () => {
          meta.hard = hard;
          saveMeta(meta);
          render();
          handlers.onChange();
        }, `tab${meta.hard === hard ? ' active' : ''}${hard ? ' hard' : ''}`);
        modes.append(b);
      }
      card.append(modes);
      if (meta.hard) card.append(h('div', 'note', `怪物等级 ×${HARD_LEVEL_MULT}，龙宝更凶；困难宝珠每颗全属性再 +10%，星星糖翻倍`));
    } else {
      card.append(h('div', 'note', '集齐六颗宝珠后开启困难模式'));
    }
    el.append(card);

    el.append(button(meta.hard && isHardUnlocked(meta) ? '开始困难冒险' : '开始冒险', handlers.onStart, 'btn big'));
    const row = h('div', 'row');
    row.append(
      button(`★ 星星糖 ${fmt(meta.candy)}`, () => openUpgrades(meta, render), 'btn small candy'),
      button('存档', () => openSave(meta, handlers.onReload), 'btn small ghost'),
    );
    el.append(row);
    el.append(soundToggles(meta));
    el.append(h('div', 'title-info', `最高等级 Lv ${fmt(meta.bestLevel)} · 冒险 ${meta.runs} 次`));
    el.append(h('div', 'hint', '方向键 / WASD 移动，手机上按住屏幕朝那个方向走'));
  };
  render();
  return () => el.remove();
}

const heroTexKey = (id: string): string => `hero_${id}`;

// ---------- 星星糖 upgrades ----------

export function openUpgrades(meta: MetaSave, onClose: () => void): void {
  openModal((panel, close) => {
    const candy = h('div', 'gold candy-chip');
    const list = h('div', 'item-list');
    panel.append(h('div', 'panel-title', '星星糖商店'), candy, h('div', 'note', '永久强化，每局都有效'), list);
    panel.append(button('关闭', () => (close(), onClose()), 'btn big'));
    const render = () => {
      candy.textContent = `★ ${fmt(meta.candy)}`;
      list.replaceChildren();
      for (const u of UPGRADES) {
        const lv = meta.upgrades[u.id];
        const maxed = lv >= u.max;
        const cost = upgradeCost(u, lv);
        const row = h('div', 'item-row');
        const info = h('div', 'item-info');
        const name = h('div', 'item-name', u.name);
        name.append(h('span', 'item-tag', `${lv} / ${u.max}`));
        info.append(name, h('div', 'item-mods', lv > 0 ? `现在：${u.desc(lv)}` : '还没有强化'));
        if (!maxed) info.append(h('div', 'item-mods next', `下一级：${u.desc(lv + 1)}`));
        const b = button(maxed ? '已满' : `★ ${fmt(cost)}`, () => {
          buyUpgrade(meta, u.id);
          saveMeta(meta);
          audio.sfx('levelup');
          render();
        }, 'btn tiny');
        b.disabled = maxed || meta.candy < cost;
        const act = h('div', 'item-actions');
        act.append(b);
        row.append(info, act);
        list.append(row);
      }
    };
    render();
  }, 'wide');
}

// ---------- save export / import ----------

export function openSave(meta: MetaSave, onImported: () => void): void {
  openModal((panel, close) => {
    panel.append(h('div', 'panel-title', '存档'));
    panel.append(h('div', 'note', '复制下面的存档码保存起来，换设备时粘贴导入即可'));
    const out = h('textarea', 'save-code');
    out.readOnly = true;
    out.value = exportMeta(meta);
    const copyMsg = h('div', 'note');
    panel.append(
      out,
      button('复制存档码', async () => {
        out.select();
        try {
          await navigator.clipboard.writeText(out.value);
          copyMsg.textContent = '已复制 ✓';
        } catch {
          copyMsg.textContent = '自动复制失败，请长按/手动复制上面的文字';
        }
      }, 'btn small'),
      copyMsg,
    );

    const input = h('textarea', 'save-code');
    input.placeholder = '在这里粘贴存档码…';
    const msg = h('div', 'note');
    panel.append(
      h('div', 'line', '导入存档'),
      input,
      button('导入（会覆盖当前进度）', () => {
        let next: MetaSave;
        try {
          next = importMeta(input.value);
        } catch (e) {
          msg.textContent = (e as Error).message;
          msg.classList.add('minus');
          return;
        }
        Object.assign(meta, next);
        saveMeta(meta);
        close();
        onImported();
      }, 'btn small ghost'),
      msg,
    );
    panel.append(button('关闭', close, 'btn big'));
  });
}

// ---------- HUD ----------

export class Hud {
  private el = h('div', 'hud');
  private level = h('span', 'hud-level');
  private zone = h('span', 'hud-zone');
  private battles = h('span', 'hud-chip');
  private gold = h('span', 'hud-chip');
  private gaugeFill = h('div', 'gauge-fill');
  private allocBtn: HTMLButtonElement;

  constructor(onAlloc: () => void, onGear: () => void, onMenu: () => void, onMap: () => void) {
    this.zone.addEventListener('click', onMap);
    this.zone.title = '查看地图';
    const top = h('div', 'hud-top');
    const left = h('div', 'hud-left');
    left.append(this.level, this.zone);
    const right = h('div', 'hud-right');
    right.append(this.battles, this.gold);
    top.append(left, right);

    const bottom = h('div', 'hud-bottom');
    const gauge = h('div', 'gauge');
    gauge.append(h('span', 'gauge-label', '遇敌'), this.gaugeFill);
    this.allocBtn = button('加点', onAlloc, 'btn small');
    bottom.append(gauge, this.allocBtn, button('装备', onGear, 'btn small'), button('菜单', onMenu, 'btn small ghost'));

    this.el.append(top, bottom);
    root().append(this.el);
  }

  update(run: Run, zoneName: string, gauge: number): void {
    this.level.textContent = `Lv ${fmt(run.level)}`;
    this.zone.textContent = `🗺 ${zoneName}`;
    this.battles.textContent = `⚔ 剩余战斗 ${run.battles}`;
    this.battles.classList.toggle('low', run.battles <= 6);
    this.gold.textContent = `● 金币 ${fmt(run.gold)}`;
    this.gaugeFill.style.width = `${Math.min(100, gauge * 100)}%`;
    this.allocBtn.textContent = run.sp > 0 ? `加点 ${fmt(run.sp)}` : '加点';
    this.allocBtn.classList.toggle('glow', run.sp > 0);
  }

  setVisible(v: boolean): void {
    this.el.style.display = v ? '' : 'none';
  }

  destroy(): void {
    this.el.remove();
  }
}

// ---------- World map ----------

const SUB_SHORT = ['入口', '小径', '深处', '秘境'];

/**
 * Overview of the block grid: each block with its level range, which ways are open (gates in pink),
 * zones still sealed, dragons left and where the hero stands.
 */
export function openWorldMap(run: Run, here: { bx: number; by: number } | null, onClose: () => void): void {
  openModal((panel, close) => {
    panel.append(h('div', 'panel-title', '地图'));
    const grid = h('div', 'world-map');
    grid.style.gridTemplateColumns = Array.from({ length: BLOCKS_X * 2 - 1 }, (_, i) => (i % 2 ? '2.4cqw' : '1fr')).join(' ');
    const open = run.unlockedZone;
    for (let gy = 0; gy < BLOCKS_Y * 2 - 1; gy++) {
      for (let gx = 0; gx < BLOCKS_X * 2 - 1; gx++) {
        const bx = gx >> 1;
        const by = gy >> 1;
        if (gx % 2 === 0 && gy % 2 === 0) {
          const b = blockAt(bx, by);
          const cell = h('div', 'wm-cell');
          if (!b) cell.classList.add('sea');
          else if (b.zone < 0) {
            cell.classList.add('town');
            cell.append(h('b', '', '小镇'));
          } else {
            const z = ZONES[b.zone];
            cell.style.background = z.tiles.g1;
            if (b.zone > open) cell.classList.add('locked');
            if (b.sub === LAIR) {
              cell.classList.add('lair');
              const beaten = run.bossesBeaten.has(b.zone);
              cell.append(h('b', '', beaten ? '✓ 龙宝' : '🐉 龙宝'), h('span', '', `Lv${fmt(bossLevelOf(run, b.zone))}`));
            } else {
              const r = subRange(b.zone, b.sub, run.hard);
              cell.append(h('b', '', `${b.zone + 1}·${SUB_SHORT[b.sub]}`), h('span', '', `${fmt(r.lo)}~${fmt(r.hi)}`));
            }
            if (b.zone > open) cell.append(h('span', 'wm-lock', '🔒'));
          }
          if (here && here.bx === bx && here.by === by) cell.classList.add('here');
          grid.append(cell);
        } else if (gx % 2 !== gy % 2) {
          // connector between two blocks
          const a = blockAt(bx, by);
          const b = gx % 2 ? blockAt(bx + 1, by) : blockAt(bx, by + 1);
          const link = h('div', `wm-link ${gx % 2 ? 'h' : 'v'}`);
          if (a && b && linked(a, b)) {
            link.classList.add(isGatePair(a, b) ? 'gate' : 'open');
            if (Math.max(a.zone, b.zone) > open) link.classList.add('shut');
          }
          grid.append(link);
        } else grid.append(h('div', ''));
      }
    }
    panel.append(grid);
    const legend = h('div', 'note', '★ 你在这里　绿线＝相通　粉线＝区域关口（打败前一只龙宝后打开）　灰线＝还没打开。每块地写着怪物等级，越深越强、经验越多。');
    panel.append(legend, button('关闭', () => (close(), onClose()), 'btn big'));
  }, 'wide');
}

const bossLevelOf = (run: Run, zone: number): number => run.bossEncounter(zone).level;

// ---------- Stat allocation ----------

export function openAlloc(run: Run, meta: MetaSave, onDone: () => void): void {
  openModal((panel, close) => {
    const pending: Alloc = emptyAlloc();
    const used = () => STAT_KEYS.reduce((s, k) => s + pending[k], 0);
    const left = () => run.sp - used();

    panel.append(h('div', 'panel-title', '分配属性点'));
    const remain = h('div', 'remain');
    panel.append(remain);

    const rows = new Map<StatKey, { value: HTMLElement; add: HTMLElement }>();
    /** Buttons that hand out points; greyed out while none are left. */
    const giveBtns: HTMLButtonElement[] = [];
    const table = h('div', 'alloc');
    for (const k of STAT_KEYS) {
      const row = h('div', 'alloc-row');
      const value = h('span', 'alloc-value');
      const add = h('span', 'alloc-add');
      const give = (n: number) => {
        pending[k] += Math.max(0, Math.min(left(), n));
        refresh();
      };
      const btns = [
        button('+1', () => give(1), 'btn tiny'),
        button('+25%', () => give(Math.max(1, Math.floor(left() * 0.25))), 'btn tiny'),
        button('全部', () => give(left()), 'btn tiny'),
      ];
      giveBtns.push(...btns);
      row.append(h('span', 'alloc-label', STAT_LABEL[k]), value, add, ...btns);
      rows.set(k, { value, add });
      table.append(row);
    }
    panel.append(table);
    panel.append(
      h(
        'div',
        'note',
        '体力每点 +6 · 攻击/防御每点 +2 · 敏捷提高连击与暴击 · 幸运提高金币和装备掉率',
      ),
    );

    const presets = h('div', 'row');
    (Object.keys(PRESET_LABEL) as Preset[]).forEach((p) => {
      const b = button(
        PRESET_LABEL[p],
        () => {
          const add = splitByPreset(left(), p);
          for (const k of STAT_KEYS) pending[k] += add[k];
          refresh();
        },
        'btn small',
      );
      giveBtns.push(b);
      presets.append(b);
    });
    presets.append(
      button(
        '重置',
        () => {
          for (const k of STAT_KEYS) pending[k] = 0;
          refresh();
        },
        'btn small ghost',
      ),
    );
    panel.append(presets);

    const autoRow = h('label', 'auto-row');
    const select = h('select');
    for (const [v, label] of [['', '关闭'], ...Object.entries(PRESET_LABEL)]) {
      const o = h('option', '', label);
      o.value = v;
      select.append(o);
    }
    select.value = meta.autoPreset ?? '';
    autoRow.append(h('span', '', '战斗后自动分配：'), select);
    panel.append(autoRow);

    panel.append(
      button('确定', () => {
        meta.autoPreset = (select.value || null) as Preset | null;
        saveMeta(meta);
        run.allocate(pending);
        if (meta.autoPreset) run.allocatePreset(meta.autoPreset);
        close();
        onDone();
      }, 'btn big'),
    );

    function refresh() {
      remain.textContent = run.sp > 0 ? `可用点数 ${fmt(left())}` : '暂时没有属性点，打怪升级后再来';
      for (const b of giveBtns) b.disabled = left() <= 0;
      const sum = emptyAlloc();
      for (const k of STAT_KEYS) sum[k] = run.alloc[k] + pending[k];
      const s = run.heroStats(sum);
      const shown: Record<StatKey, number> = { hp: s.maxHp, atk: s.atk, def: s.def, agi: s.agi, luk: sum.luk };
      for (const k of STAT_KEYS) {
        const r = rows.get(k)!;
        r.value.textContent = fmt(shown[k]);
        r.add.textContent = pending[k] > 0 ? `+${fmt(pending[k])}` : '';
      }
    }
    refresh();
  });
}

// ---------- Battle result ----------

export function openBattleResult(summary: BattleSummary, enemyName: string, onContinue: () => void): void {
  openModal((panel, close) => {
    panel.append(h('div', `panel-title ${summary.win ? 'win' : 'lose'}`, summary.win ? '胜利！' : '呜…打不过'));
    const list = h('div', 'result');
    if (summary.win) {
      const gained = summary.levelAfter - summary.levelBefore;
      list.append(
        h('div', 'lv', `Lv ${fmt(summary.levelBefore)} → ${fmt(summary.levelAfter)}${gained > 0 ? `（+${fmt(gained)}）` : ''}`),
        h('div', '', `打败了 ${enemyName}`),
        h('div', '', `经验 +${fmt(summary.exp)}　金币 +${fmt(summary.gold)}`),
      );
      if (summary.spGained > 0) list.append(h('div', '', `获得属性点 ${fmt(summary.spGained)}`));
    } else {
      list.append(h('div', '', `${enemyName} 太强了，先去别处变强吧`));
    }
    const d = summary.battlesDelta;
    list.append(h('div', d >= 0 ? 'plus' : 'minus', `剩余战斗 ${d >= 0 ? '+' : ''}${d}`));
    if (summary.bossCleared !== null) list.append(h('div', 'plus', '新区域的关口打开了！商店有新货了'));
    panel.append(list);
    if (summary.drop) {
      const it = ITEM_BY_ID[summary.drop];
      const box = h('div', 'drop');
      const text =
        summary.dropPlus === null
          ? `「${it.name}」已经满级，换成了金币`
          : summary.dropPlus === 0
            ? `掉落了「${it.name}」！已放进仓库，以后每局都能用`
            : `又拿到「${it.name}」，继承强化到 +${summary.dropPlus}！`;
      box.append(icon(`item_${it.id}`, 'item-icon'), h('span', '', text));
      panel.append(box);
    }
    if (summary.newPearl !== null) {
      const z = ZONES[summary.newPearl];
      const box = h('div', 'pearl-get');
      const hard = state.run?.hard ?? false;
      box.append(icon(`pearl_${summary.newPearl}`, 'pearl big'), h('div', '', `得到了「${z.boss.pearlName}」${hard ? '（困难）' : ''}！`));
      box.append(h('div', 'note', hard ? '每颗困难宝珠永久提升全属性 10%' : '每颗宝珠永久提升全属性 15%'));
      panel.append(box);
    }
    const run = state.run;
    if (run) {
      // Shop / gear opens on top of the result; closing it comes back here.
      panel.append(button('● 商店 / 装备', () => openGear(run, () => saveMeta(state.meta)), 'btn small candy'));
    }
    panel.append(button('继续', () => (close(), onContinue()), 'btn big'));
    if (summary.newPearl !== null) {
      audio.sfx('pearl');
      buzz([40, 60, 40]);
    } else if (summary.levelAfter > summary.levelBefore) audio.sfx('levelup');
    if (summary.drop) setTimeout(() => audio.sfx('coin'), 250);
  });
}

// ---------- Confirm / menu / run end ----------

export function openConfirm(title: string, lines: string[], yes: string, no: string, onYes: () => void, onNo: () => void): void {
  openModal((panel, close) => {
    panel.append(h('div', 'panel-title', title));
    for (const l of lines) panel.append(h('div', 'line', l));
    const row = h('div', 'row');
    row.append(button(yes, () => (close(), onYes()), 'btn'), button(no, () => (close(), onNo()), 'btn ghost'));
    panel.append(row);
  });
}

export function openMenu(onResume: () => void, onGiveUp: () => void): void {
  openModal((panel, close) => {
    panel.append(h('div', 'panel-title', '菜单'));
    panel.append(pearlRow(state.meta, null, state.run?.hard ?? false));
    panel.append(soundToggles(state.meta));
    panel.append(button('继续冒险', () => (close(), onResume()), 'btn big'));
    panel.append(button('结束本局', () => (close(), onGiveUp()), 'btn ghost'));
  });
}

export function openRunEnd(run: Run, meta: MetaSave, onAgain: () => void, onTitle: () => void): void {
  openModal((panel, close) => {
    panel.append(h('div', 'panel-title', '冒险结束'));
    panel.append(h('div', 'big-num', `Lv ${fmt(run.level)}`));
    const list = h('div', 'result');
    list.append(
      h('div', '', run.level >= meta.bestLevel ? '🎉 新纪录！' : `最高纪录 Lv ${fmt(meta.bestLevel)}`),
      h('div', '', `本局击败龙宝 ${run.bossesBeaten.size} 只`),
    );
    if (run.newPearls.length) {
      list.append(h('div', 'plus', `新${run.hard ? '困难' : ''}宝珠：${run.newPearls.map((z) => ZONES[z].boss.pearlName).join('、')}`));
    }
    list.append(h('div', 'candy-get', `★ 星星糖 +${fmt(run.candyEarned)}（共 ${fmt(meta.candy)}）`));
    panel.append(list);
    panel.append(pearlRow(meta, null, run.hard));
    if (pearlCount(meta) === ZONES.length) panel.append(h('div', 'dream', '✨ 六颗宝珠集齐，梦想成真！✨'));
    const row = h('div', 'row');
    row.append(button('再来一局', () => (close(), onAgain()), 'btn'), button('回到标题', () => (close(), onTitle()), 'btn ghost'));
    panel.append(row);
  });
}

// ---------- Gear: shop + 仓库 ----------

const plusName = (it: Item, plus: number): string => (plus > 0 ? `${it.name} +${plus}` : it.name);

function itemRow(run: Run, it: Item, actions: HTMLElement[]): HTMLElement {
  const row = h('div', 'item-row');
  const owned = run.owns(it.id);
  const plus = run.plus(it.id);
  if (run.isEquipped(it.id)) row.classList.add('equipped');
  const info = h('div', 'item-info');
  const name = h('div', 'item-name', plusName(it, plus));
  name.append(h('span', 'item-tag', SLOT_LABEL[it.slot]));
  if (!it.shop) name.append(h('span', 'item-tag rare', '掉落限定'));
  if (run.isEquipped(it.id)) name.append(h('span', 'item-tag on', '装备中'));
  else if (owned) name.append(h('span', 'item-tag', '已拥有'));
  info.append(name, h('div', 'item-mods', describeMods(itemMods(it, plus)).join(' · ')));
  if (owned && plus < MAX_PLUS) {
    info.append(h('div', 'item-mods next', `+${plus + 1}：${describeMods(itemMods(it, plus + 1)).join(' · ')}`));
  }
  const act = h('div', 'item-actions');
  act.append(...actions);
  row.append(icon(`item_${it.id}`, 'item-icon'), info, act);
  return row;
}

/** Enhance button for an owned item, or a label saying why it can't be enhanced with gold. */
function enhanceButton(run: Run, it: Item, render: () => void): HTMLElement {
  const plus = run.plus(it.id);
  if (plus >= MAX_PLUS) return h('span', 'item-tag on', '满级');
  const cost = run.enhancePrice(it.id);
  if (cost === null) return h('span', 'item-tag', '靠掉落继承');
  const b = button(`强化 ● ${fmt(cost)}`, () => (run.enhance(it.id), audio.sfx('coin'), render()), 'btn tiny');
  b.disabled = !run.canEnhance(it.id);
  return b;
}

export function openGear(run: Run, onClose: () => void): void {
  openModal((panel, close) => {
    let tab: 'shop' | 'bag' | 'book' = 'shop';
    const head = h('div', 'gear-head');
    const gold = h('div', 'gold');
    const slots = h('div', 'slots');
    const tabs = h('div', 'tabs');
    const list = h('div', 'item-list');
    const tabBtns = {
      shop: button('商店', () => ((tab = 'shop'), render()), 'tab'),
      bag: button('仓库', () => ((tab = 'bag'), render()), 'tab'),
      book: button('图鉴', () => ((tab = 'book'), render()), 'tab'),
    };
    tabs.append(tabBtns.shop, tabBtns.bag, tabBtns.book);
    head.append(h('div', 'panel-title', '装备'), gold);
    panel.append(
      head,
      slots,
      tabs,
      list,
      h('div', 'note', `装备永久保留，每局都能用；金币每局清空。金币最多强化到 +${GOLD_PLUS_CAP}，再往上要靠打到重复装备（继承）。`),
      button('关闭', () => (close(), onClose()), 'btn big'),
    );

    function slotBox(label: string, id: string | null): HTMLElement {
      const box = h('div', 'slot');
      if (id) {
        box.append(icon(`item_${id}`, 'item-icon'));
        const p = run.plus(id);
        if (p > 0) box.append(h('span', 'slot-plus', `+${p}`));
        box.title = plusName(ITEM_BY_ID[id], p);
        box.classList.add('filled');
        box.addEventListener('click', () => (run.unequip(id), render()));
      } else box.append(h('span', 'slot-empty', label));
      return box;
    }

    function lockedSlot(): HTMLElement {
      const cost = run.slotPrice()!;
      const box = h('button', 'slot locked');
      box.append(h('span', 'slot-empty', `🔒\n● ${fmt(cost)}`));
      box.title = `花 ${fmt(cost)} 金币永久解锁一个饰品栏`;
      box.disabled = run.gold < cost;
      box.addEventListener('click', () => (run.unlockSlot(), audio.sfx('coin'), render()));
      return box;
    }

    function render(): void {
      gold.textContent = `● ${fmt(run.gold)}`;
      const charmBoxes = run.equipped.charms.map((id) => slotBox('饰品', id));
      const locked = MAX_CHARM_SLOTS - run.equipped.charms.length;
      slots.replaceChildren(
        slotBox('武器', run.equipped.weapon),
        slotBox('护甲', run.equipped.armor),
        ...charmBoxes,
        ...(locked > 0 ? [lockedSlot()] : []),
      );
      tabBtns.shop.classList.toggle('active', tab === 'shop');
      tabBtns.bag.classList.toggle('active', tab === 'bag');
      tabBtns.book.classList.toggle('active', tab === 'book');
      list.replaceChildren();
      if (tab === 'book') return renderBook();

      if (tab === 'shop') {
        const items = run.shopItems();
        for (const it of [...items].reverse()) {
          let act: HTMLElement;
          if (run.owns(it.id)) act = enhanceButton(run, it, render);
          else {
            const buy = button(`● ${fmt(run.price(it.id))}`, () => (run.buy(it.id), audio.sfx('coin'), render()), 'btn tiny');
            buy.disabled = !run.canBuy(it.id);
            act = buy;
          }
          list.append(itemRow(run, it, [act]));
        }
        const lockedTier = ITEMS.find((it) => !items.includes(it))?.tier;
        if (lockedTier !== undefined) {
          list.append(h('div', 'note', `打败「${ZONES[lockedTier - 1].boss.name}」后会进新货`));
        }
      } else {
        const owned = ITEMS.filter((it) => run.owns(it.id));
        if (!owned.length) list.append(h('div', 'note', '仓库空空的，去商店看看吧'));
        for (const it of owned) {
          const eq = run.isEquipped(it.id);
          list.append(
            itemRow(run, it, [
              button(eq ? '卸下' : '装备', () => (eq ? run.unequip(it.id) : run.equip(it.id), render()), 'btn tiny'),
              enhanceButton(run, it, render),
            ]),
          );
        }
      }
    }
    /** Every item with where it comes from and, for drops, the chance at the hero's current luck. */
    function renderBook(): void {
      const f = run.luckFactor();
      const owned = ITEMS.filter((it) => run.owns(it.id)).length;
      list.append(
        h(
          'div',
          'note',
          `已收集 ${owned} / ${ITEMS.length}　幸运 ${fmt(run.alloc.luk)}（掉率加成 ${Math.round(f * 100)}%）` +
            (run.dropMult > 1 ? `　角色掉率 ×${run.dropMult}` : '') +
            (run.hard ? `　困难掉落直接 +${HARD_DROP_PLUS}` : ''),
        ),
      );
      ZONES.forEach((z, zi) => {
        list.append(h('div', 'book-zone', `${zi + 1}. ${z.name}`));
        for (const it of ITEMS.filter((x) => x.tier === zi)) {
          const known = run.owns(it.id) || it.shop;
          const row = h('div', 'item-row book');
          if (!run.owns(it.id)) row.classList.add('unowned');
          const info = h('div', 'item-info');
          const name = h('div', 'item-name', known ? plusName(it, run.plus(it.id)) : '？？？');
          name.append(h('span', 'item-tag', SLOT_LABEL[it.slot]));
          if (!it.shop) name.append(h('span', 'item-tag rare', '掉落限定'));
          info.append(name);
          if (known) info.append(h('div', 'item-mods', describeMods(itemMods(it, run.plus(it.id))).join(' · ')));
          const where: string[] = [];
          if (it.shop) where.push(zi === 0 ? '商店' : `商店（打败${ZONES[zi - 1].boss.name}后）`);
          for (const src of dropSources(it.id)) {
            const rate = itemDropRates(dropTable(src.zone, src.species), f, run.dropMult).get(it.id) ?? 0;
            where.push(`${src.name} ${rate >= 0.01 ? (rate * 100).toFixed(1) : (rate * 100).toFixed(2)}%`);
          }
          info.append(h('div', 'item-mods next', `来源：${where.join('、')}`));
          const ico = icon(`item_${it.id}`, 'item-icon');
          if (!known) ico.classList.add('silhouette');
          row.append(ico, info);
          list.append(row);
        }
      });
    }

    render();
  }, 'wide');
}

// ---------- sound toggles ----------

function soundToggles(meta: MetaSave): HTMLElement {
  const row = h('div', 'row sound-row');
  const render = () => {
    row.replaceChildren(
      button(meta.settings.sfx ? '🔊 音效 开' : '🔇 音效 关', () => toggle('sfx'), `btn tiny ${meta.settings.sfx ? '' : 'ghost'}`),
      button(meta.settings.music ? '🎵 音乐 开' : '🎵 音乐 关', () => toggle('music'), `btn tiny ${meta.settings.music ? '' : 'ghost'}`),
    );
  };
  const toggle = (k: 'sfx' | 'music') => {
    meta.settings[k] = !meta.settings[k];
    applyAudioSettings(meta.settings.sfx, meta.settings.music);
    saveMeta(meta);
    render();
  };
  render();
  return row;
}

// ---------- toast ----------

/** Brief message at the top of the screen that fades by itself. */
export function showToast(text: string): void {
  root().querySelector('.toast')?.remove();
  const t = h('div', 'toast', text);
  root().append(t);
  setTimeout(() => t.classList.add('out'), 1600);
  setTimeout(() => t.remove(), 2100);
}
