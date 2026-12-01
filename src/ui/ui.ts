import { ZONES } from '../core/data';
import { fmt } from '../core/format';
import { CHARM_SLOTS, describeMods, ITEM_BY_ID, ITEMS, itemPrice, sellPrice, SLOT_LABEL, type Item } from '../core/items';
import type { BattleSummary, Run } from '../core/run';
import { pearlCount, saveMeta, type MetaSave } from '../core/save';
import {
  emptyAlloc,
  heroStats,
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

function pearlRow(meta: MetaSave, highlight: number | null = null): HTMLElement {
  const row = h('div', 'pearls');
  ZONES.forEach((z, i) => {
    const img = icon(meta.pearls[i] ? `pearl_${i}` : 'pearl_empty', 'pearl');
    img.title = meta.pearls[i] ? z.boss.pearlName : '？？？';
    if (i === highlight) img.classList.add('new');
    row.append(img);
  });
  return row;
}

// ---------- Title ----------

export function showTitle(meta: MetaSave, onStart: () => void): () => void {
  const el = h('div', 'title-screen');
  el.append(h('div', 'logo', '圆我龙珠梦'), h('div', 'subtitle', '收集六颗宝珠，圆一个小小的梦'));
  el.append(pearlRow(meta));
  if (pearlCount(meta) === ZONES.length) el.append(h('div', 'dream', '✨ 梦想成真！六颗宝珠都在你身边 ✨'));
  const info = h('div', 'title-info');
  info.append(
    h('div', '', `已收集宝珠 ${pearlCount(meta)} / ${ZONES.length}（每颗全属性 +15%）`),
    h('div', '', `最高等级 Lv ${fmt(meta.bestLevel)} · 冒险次数 ${meta.runs}`),
  );
  el.append(info);
  el.append(button('开始冒险', onStart, 'btn big'));
  el.append(h('div', 'hint', '方向键 / WASD 移动，手机上按住屏幕朝那个方向走'));
  root().append(el);
  return () => el.remove();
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
      const s = heroStats(sum, pearlCount(meta));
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
      box.append(icon(`pearl_${summary.newPearl}`, 'pearl big'), h('div', '', `得到了「${z.boss.pearlName}」！`));
      box.append(h('div', 'note', '每颗宝珠永久提升全属性 15%'));
      panel.append(box);
    }
    panel.append(button('继续', () => (close(), onContinue()), 'btn big'));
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
    panel.append(pearlRow(state.meta));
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
    if (run.newPearls.length) list.append(h('div', 'plus', `新宝珠：${run.newPearls.map((z) => ZONES[z].boss.pearlName).join('、')}`));
    panel.append(list);
    panel.append(pearlRow(meta));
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
          const buy = button(owned ? '已拥有' : `● ${fmt(price)}`, () => (run.buy(it.id), render()), 'btn tiny');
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
