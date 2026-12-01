import { applyAudioSettings, audio, buzz } from '../audio/audio';
import { ZONES } from '../core/data';
import { fmt } from '../core/format';
import { CHARM_SLOTS, describeMods, ITEM_BY_ID, ITEMS, itemPrice, sellPrice, SLOT_LABEL, type Item } from '../core/items';
import type { BattleSummary, Run } from '../core/run';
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

  constructor(onAlloc: () => void, onGear: () => void, onMenu: () => void) {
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
    this.zone.textContent = zoneName;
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
    const table = h('div', 'alloc');
    for (const k of STAT_KEYS) {
      const row = h('div', 'alloc-row');
      const value = h('span', 'alloc-value');
      const add = h('span', 'alloc-add');
      const give = (n: number) => {
        pending[k] += Math.max(0, Math.min(left(), n));
        refresh();
      };
      row.append(
        h('span', 'alloc-label', STAT_LABEL[k]),
        value,
        add,
        button('+1', () => give(1), 'btn tiny'),
        button('+25%', () => give(Math.max(1, Math.floor(left() * 0.25))), 'btn tiny'),
        button('全部', () => give(left()), 'btn tiny'),
      );
      rows.set(k, { value, add });
      table.append(row);
    }
    panel.append(table);
    panel.append(
      h(
        'div',
        'note',
        '体力每点 +6 · 攻击/防御每点 +2 · 敏捷提高连击与暴击 · 幸运增加金币',
      ),
    );

    const presets = h('div', 'row');
    (Object.keys(PRESET_LABEL) as Preset[]).forEach((p) =>
      presets.append(
        button(
          PRESET_LABEL[p],
          () => {
            const add = splitByPreset(left(), p);
            for (const k of STAT_KEYS) pending[k] += add[k];
            refresh();
          },
          'btn small',
        ),
      ),
    );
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
      remain.textContent = `可用点数 ${fmt(left())}`;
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
    if (summary.bossCleared !== null) list.append(h('div', 'plus', '前方的桥通了！商店有新货了'));
    panel.append(list);
    if (summary.drop) {
      const it = ITEM_BY_ID[summary.drop];
      const box = h('div', 'drop');
      box.append(icon(`item_${it.id}`, 'item-icon'), h('span', '', `掉落了「${it.name}」！`));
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

// ---------- Gear: shop + bag ----------

function itemRow(run: Run, it: Item, actions: HTMLElement[]): HTMLElement {
  const row = h('div', 'item-row');
  if (run.isEquipped(it.id)) row.classList.add('equipped');
  const info = h('div', 'item-info');
  const name = h('div', 'item-name', it.name);
  name.append(h('span', 'item-tag', SLOT_LABEL[it.slot]));
  if (run.isEquipped(it.id)) name.append(h('span', 'item-tag on', '装备中'));
  info.append(name, h('div', 'item-mods', describeMods(it.mods).join(' · ')));
  const act = h('div', 'item-actions');
  act.append(...actions);
  row.append(icon(`item_${it.id}`, 'item-icon'), info, act);
  return row;
}

export function openGear(run: Run, onClose: () => void): void {
  openModal((panel, close) => {
    let tab: 'shop' | 'bag' = 'shop';
    const head = h('div', 'gear-head');
    const gold = h('div', 'gold');
    const slots = h('div', 'slots');
    const tabs = h('div', 'tabs');
    const list = h('div', 'item-list');
    const tabBtns = {
      shop: button('商店', () => ((tab = 'shop'), render()), 'tab'),
      bag: button('背包', () => ((tab = 'bag'), render()), 'tab'),
    };
    tabs.append(tabBtns.shop, tabBtns.bag);
    head.append(h('div', 'panel-title', '装备'), gold);
    panel.append(head, slots, tabs, list, button('关闭', () => (close(), onClose()), 'btn big'));

    function slotBox(label: string, id: string | null): HTMLElement {
      const box = h('div', 'slot');
      if (id) {
        box.append(icon(`item_${id}`, 'item-icon'));
        box.title = ITEM_BY_ID[id].name;
        box.classList.add('filled');
        box.addEventListener('click', () => (run.unequip(id), render()));
      } else box.append(h('span', 'slot-empty', label));
      return box;
    }

    function render(): void {
      gold.textContent = `● ${fmt(run.gold)}`;
      slots.replaceChildren(
        slotBox('武器', run.equipped.weapon),
        slotBox('护甲', run.equipped.armor),
        ...Array.from({ length: CHARM_SLOTS }, (_, i) => slotBox('饰品', run.equipped.charms[i])),
      );
      tabBtns.shop.classList.toggle('active', tab === 'shop');
      tabBtns.bag.classList.toggle('active', tab === 'bag');
      list.replaceChildren();

      if (tab === 'shop') {
        const items = run.shopItems();
        for (const it of [...items].reverse()) {
          const owned = run.bag.has(it.id);
          const price = itemPrice(it);
          const buy = button(owned ? '已拥有' : `● ${fmt(price)}`, () => (run.buy(it.id), audio.sfx('coin'), render()), 'btn tiny');
          buy.disabled = !run.canBuy(it.id);
          list.append(itemRow(run, it, [buy]));
        }
        const lockedTier = ITEMS.find((it) => !items.includes(it))?.tier;
        if (lockedTier !== undefined) {
          list.append(h('div', 'note', `打败「${ZONES[lockedTier - 1].boss.name}」后会进新货`));
        }
      } else {
        const owned = ITEMS.filter((it) => run.bag.has(it.id));
        if (!owned.length) list.append(h('div', 'note', '背包空空的，去商店看看吧'));
        for (const it of owned) {
          const eq = run.isEquipped(it.id);
          list.append(
            itemRow(run, it, [
              button(eq ? '卸下' : '装备', () => (eq ? run.unequip(it.id) : run.equip(it.id), render()), 'btn tiny'),
              button(`卖 ${fmt(sellPrice(it))}`, () => (run.sell(it.id), render()), 'btn tiny ghost'),
            ]),
          );
        }
      }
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
