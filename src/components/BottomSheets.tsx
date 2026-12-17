import React, {useEffect, useRef, useState} from 'react';
import type {
  AuthSession,
  CreditDealer,
  CreditSelection,
  HotLead,
  LeadSelection,
  MainDealer,
  MainSelection,
  SortState,
  TerritoryRulesResponse,
  ViewKey,
  ViewState,
} from '../types/dashboard';
import {buildUserTerritoryScope, isSalesPersonType} from '../utils/territory';
import {
  SORT_FIELDS,
  applyDatePreset,
  buildReminder,
  fmtMaybeDate,
  formatDate,
  hlAgo,
  hlBadgeClass,
  hlDigits,
  hlIsUrl,
  inr,
  parseDate,
  str,
} from '../utils/dashboard';

interface SwipeSheetProps {
  id: string;
  open: boolean;
  tall?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

const SwipeSheet: React.FC<SwipeSheetProps> = ({id, open, tall, onClose, children}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const y0Ref = useRef<number | null>(null);
  const dyRef = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    y0Ref.current = e.touches[0].clientY;
    dyRef.current = 0;
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (y0Ref.current === null || !sheetRef.current) return;
    const dy = Math.max(0, e.touches[0].clientY - y0Ref.current);
    dyRef.current = dy;
    sheetRef.current.style.transform = `translateY(${dy}px)`;
  };

  const handleTouchEnd = () => {
    if (sheetRef.current) {
      sheetRef.current.style.transition = '';
      sheetRef.current.style.transform = '';
    }
    if (dyRef.current > 90) {
      onClose();
    }
    y0Ref.current = null;
    dyRef.current = 0;
  };

  return (
    <div
      ref={sheetRef}
      id={id}
      className={`sheet${tall ? ' tall' : ''}${open ? ' show' : ''}`}
      role="dialog"
      aria-modal="true"
    >
      {React.Children.map(children, child => {
        if (React.isValidElement<{className?: string}>(child) && child.props.className === 'sheet-grab') {
          return React.cloneElement(child as React.ReactElement<React.HTMLAttributes<HTMLDivElement>>, {
            onTouchStart: handleTouchStart,
            onTouchMove: handleTouchMove,
            onTouchEnd: handleTouchEnd,
          });
        }
        return child;
      })}
    </div>
  );
};

interface FilterSheetProps {
  open: boolean;
  view: ViewKey;
  resultCount: number;
  mainState: ViewState<MainSelection>;
  creditState: ViewState<CreditSelection>;
  overdueState: ViewState<CreditSelection>;
  leadsState: ViewState<LeadSelection>;
  mainOptions: {
    dealer: string[];
    state: string[];
    status: string[];
    salesPerson: string[];
    salesPersonCounts: Record<string, number>;
  };
  creditOptions: {
    billingType: string[];
    creditDays: string[];
    salesPerson: string[];
    salesPersonCounts: Record<string, number>;
  };
  leadsOptions: {
    state: string[];
    salesPerson: string[];
    salesPersonCounts: Record<string, number>;
    sc: string[];
    status: string[];
  };
  onClose: () => void;
  onReset: () => void;
  onUpdateMain: (updater: (prev: ViewState<MainSelection>) => ViewState<MainSelection>) => void;
  onUpdateCredit: (
    targetView: 'credit' | 'overdue',
    updater: (prev: ViewState<CreditSelection>) => ViewState<CreditSelection>
  ) => void;
  onUpdateLeads: (updater: (prev: ViewState<LeadSelection>) => ViewState<LeadSelection>) => void;
}

export const FilterSheet: React.FC<FilterSheetProps> = ({
  open,
  view,
  resultCount,
  mainState,
  creditState,
  overdueState,
  leadsState,
  mainOptions,
  creditOptions,
  leadsOptions,
  onClose,
  onReset,
  onUpdateMain,
  onUpdateCredit,
  onUpdateLeads,
}) => {
  const [dealerQuery, setDealerQuery] = useState('');

  useEffect(() => {
    if (!open) setDealerQuery('');
  }, [open]);

  const currentState =
    view === 'main'
      ? mainState
      : view === 'leads'
        ? leadsState
        : view === 'overdue'
          ? overdueState
          : creditState;

  const updateDate = (patch: {from?: string; to?: string; preset?: string}) => {
    if (view === 'main') {
      onUpdateMain(prev => ({...prev, ...patch}));
    } else if (view === 'leads') {
      onUpdateLeads(prev => ({...prev, ...patch}));
    } else {
      onUpdateCredit(view, prev => ({...prev, ...patch}));
    }
  };

  const handleDateInput = (which: 'from' | 'to', val: string) => {
    let nextFrom = which === 'from' ? val : currentState.from;
    let nextTo = which === 'to' ? val : currentState.to;
    if (nextFrom && nextTo && nextFrom > nextTo) {
      const tmp = nextFrom;
      nextFrom = nextTo;
      nextTo = tmp;
    }
    updateDate({from: nextFrom, to: nextTo, preset: ''});
  };

  const toggleMainSet = (key: keyof MainSelection, val: string) => {
    onUpdateMain(prev => {
      const next = new Set(prev.sel[key]);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return {...prev, sel: {...prev.sel, [key]: next}};
    });
  };

  const clearMainSet = (key: keyof MainSelection) => {
    onUpdateMain(prev => ({...prev, sel: {...prev.sel, [key]: new Set()}}));
  };

  const toggleCreditSet = (key: keyof CreditSelection, val: string) => {
    const target = view === 'overdue' ? 'overdue' : 'credit';
    onUpdateCredit(target, prev => {
      const next = new Set(prev.sel[key]);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return {...prev, sel: {...prev.sel, [key]: next}};
    });
  };

  const clearCreditSet = (key: keyof CreditSelection) => {
    const target = view === 'overdue' ? 'overdue' : 'credit';
    onUpdateCredit(target, prev => ({...prev, sel: {...prev.sel, [key]: new Set()}}));
  };

  const toggleLeadsSet = (key: keyof LeadSelection, val: string) => {
    onUpdateLeads(prev => {
      const next = new Set(prev.sel[key]);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return {...prev, sel: {...prev.sel, [key]: next}};
    });
  };

  const clearLeadsSet = (key: keyof LeadSelection) => {
    onUpdateLeads(prev => ({...prev, sel: {...prev.sel, [key]: new Set()}}));
  };

  const presets: Array<[string, string]> = [
    ['thisMonth', 'This Month'],
    ['lastMonth', 'Last Month'],
    ['last30', 'Last 30 Days'],
    ['thisFY', 'This FY'],
    ['lastFY', 'Last FY'],
  ];

  const q = dealerQuery.trim().toLowerCase();
  const visibleDealers = mainOptions.dealer.filter(n => !q || n.toLowerCase().includes(q));

  const renderChipGroup = (
    label: string,
    items: Array<[string, string]>,
    selectedSet: Set<string>,
    onToggle: (val: string) => void,
    onClear: () => void
  ) => {
    if (!items.length) return null;
    return (
      <div className="f-group">
        <div className="f-label">
          <span>{label}</span>
          {selectedSet.size > 0 && (
            <button type="button" className="link-btn" onClick={onClear}>
              Clear ({selectedSet.size})
            </button>
          )}
        </div>
        <div className="chips">
          {items.map(([val, lab]) => (
            <button
              type="button"
              key={val}
              className={`chip ${selectedSet.has(val) ? 'on' : ''}`}
              onClick={() => onToggle(val)}
            >
              {lab}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderSalesPersonFilter = () => {
    const list =
      view === 'main'
        ? mainOptions.salesPerson
        : view === 'leads'
          ? leadsOptions.salesPerson
          : creditOptions.salesPerson;
    if (!list.length) return null;
    const counts =
      view === 'main'
        ? mainOptions.salesPersonCounts
        : view === 'leads'
          ? leadsOptions.salesPersonCounts
          : creditOptions.salesPersonCounts;
    const selectedSet =
      view === 'main'
        ? mainState.sel.salesPerson
        : view === 'leads'
          ? leadsState.sel.salesPerson
          : (currentState.sel as CreditSelection).salesPerson;
    const handleToggle = (val: string) => {
      if (view === 'main') toggleMainSet('salesPerson', val);
      else if (view === 'leads') toggleLeadsSet('salesPerson', val);
      else toggleCreditSet('salesPerson', val);
    };
    const handleClear = () => {
      if (view === 'main') clearMainSet('salesPerson');
      else if (view === 'leads') clearLeadsSet('salesPerson');
      else clearCreditSet('salesPerson');
    };

    return (
      <div className="f-group">
        <div className="f-label">
          <span>👤 Sales Person</span>
          {selectedSet.size > 0 && (
            <button type="button" className="link-btn" onClick={handleClear}>
              Clear ({selectedSet.size})
            </button>
          )}
        </div>
        <div className="chips">
          {list.map((sp, idx) => {
            const isOn = selectedSet.has(sp);
            const cnt = counts[sp] || 0;
            return (
              <button
                type="button"
                key={sp}
                className={`chip sp-chip sp-c${idx % 8}${isOn ? ' on' : ''}`}
                onClick={() => handleToggle(sp)}
              >
                <span>{sp}</span>
                <span className="chip-cnt num">{cnt}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <SwipeSheet id="filterSheet" open={open} onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div>
            <div className="sheet-title">Filters</div>
            <div className="sheet-sub">
              {view === 'main'
                ? 'Dealers dashboard'
                : view === 'overdue'
                  ? 'Overdue page'
                  : view === 'leads'
                    ? 'Hot Leads Data'
                    : 'Credit billing page'}
            </div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body">
        {renderSalesPersonFilter()}

        <div className="f-group">
          <div className="f-label">
            <span>{view === 'leads' ? '📅 Lead Date Range' : '📅 Billing Date Range'}</span>
            {(currentState.from || currentState.to) && (
              <button
                type="button"
                className="link-btn"
                onClick={() => updateDate({from: '', to: '', preset: ''})}
              >
                Clear
              </button>
            )}
          </div>
          <div className="chips">
            {presets.map(([val, lab]) => (
              <button
                type="button"
                key={val}
                className={`chip ${currentState.preset === val ? 'on' : ''}`}
                onClick={() => updateDate(applyDatePreset(currentState.preset, val))}
              >
                {lab}
              </button>
            ))}
          </div>
          <div className="date-row">
            <div>
              <label htmlFor="fFrom">From</label>
              <input
                type="date"
                id="fFrom"
                value={currentState.from}
                onChange={e => handleDateInput('from', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="fTo">To</label>
              <input
                type="date"
                id="fTo"
                value={currentState.to}
                onChange={e => handleDateInput('to', e.target.value)}
              />
            </div>
          </div>
        </div>

        {view === 'main' ? (
          <>
            <div className="f-group">
              <div className="f-label">
                <span>🏢 Dealers</span>
                {mainState.sel.dealer.size > 0 && (
                  <button type="button" className="link-btn" onClick={() => clearMainSet('dealer')}>
                    Clear ({mainState.sel.dealer.size})
                  </button>
                )}
              </div>
              <input
                className="dealer-search"
                id="dealerSearch"
                placeholder="Search dealer in list..."
                autoComplete="off"
                value={dealerQuery}
                onChange={e => setDealerQuery(e.target.value)}
              />
              <div className="check-list" id="dealerList">
                {visibleDealers.length ? (
                  visibleDealers.map(name => (
                    <label key={name} className="check-item">
                      <input
                        type="checkbox"
                        checked={mainState.sel.dealer.has(name)}
                        onChange={() => toggleMainSet('dealer', name)}
                      />
                      <span>{name}</span>
                    </label>
                  ))
                ) : (
                  <div className="check-item">No dealers</div>
                )}
              </div>
            </div>

            {renderChipGroup(
              '🗺️ State',
              mainOptions.state.map(x => [x, x]),
              mainState.sel.state,
              val => toggleMainSet('state', val),
              () => clearMainSet('state')
            )}

            {renderChipGroup(
              '✅ Active Status',
              mainOptions.status.map(x => [x, x]),
              mainState.sel.status,
              val => toggleMainSet('status', val),
              () => clearMainSet('status')
            )}
          </>
        ) : view === 'leads' ? (
          <>
            {renderChipGroup(
              '🔥 Latest Status',
              leadsOptions.status.map(x => [x, x]),
              leadsState.sel.status,
              val => toggleLeadsSet('status', val),
              () => clearLeadsSet('status')
            )}

            {renderChipGroup(
              '🎯 SC',
              leadsOptions.sc.map(x => [x, x]),
              leadsState.sel.sc,
              val => toggleLeadsSet('sc', val),
              () => clearLeadsSet('sc')
            )}

            {renderChipGroup(
              '🗺️ State',
              leadsOptions.state.map(x => [x, x]),
              leadsState.sel.state,
              val => toggleLeadsSet('state', val),
              () => clearLeadsSet('state')
            )}
          </>
        ) : (
          <>
            {renderChipGroup(
              '⚠️ Outstanding Status',
              [
                ['has', 'Outstanding'],
                ['no', 'Paid'],
              ],
              (currentState.sel as CreditSelection).outstanding,
              val => toggleCreditSet('outstanding', val),
              () => clearCreditSet('outstanding')
            )}

            {renderChipGroup(
              '🧾 Billing Type',
              creditOptions.billingType.map(x => [x, x]),
              (currentState.sel as CreditSelection).billingType,
              val => toggleCreditSet('billingType', val),
              () => clearCreditSet('billingType')
            )}

            {renderChipGroup(
              '⏳ Credit Days',
              creditOptions.creditDays.map(x => [x, `${x} Days`]),
              (currentState.sel as CreditSelection).creditDays,
              val => toggleCreditSet('creditDays', val),
              () => clearCreditSet('creditDays')
            )}
          </>
        )}
      </div>

      <div className="sheet-foot">
        <button type="button" className="btn btn-ghost" onClick={onReset}>
          Reset
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {`Show ${resultCount} Result${resultCount === 1 ? '' : 's'}`}
        </button>
      </div>
    </SwipeSheet>
  );
};

interface SortSheetProps {
  open: boolean;
  view: ViewKey;
  sort: SortState;
  onSelectSort: (col: string | null) => void;
  onClose: () => void;
}

export const SortSheet: React.FC<SortSheetProps> = ({open, view, sort, onSelectSort, onClose}) => {
  const dirLabel = (type: 'text' | 'num' | 'date', dir: 'asc' | 'desc') => {
    if (type === 'text') return dir === 'asc' ? 'A → Z ▲' : 'Z → A ▼';
    if (type === 'date') return dir === 'asc' ? 'Oldest first ▲' : 'Newest first ▼';
    return dir === 'asc' ? 'Low → High ▲' : 'High → Low ▼';
  };

  const handleClick = (col: string | null) => {
    onSelectSort(col);
    setTimeout(onClose, 220);
  };

  return (
    <SwipeSheet id="sortSheet" open={open} onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div>
            <div className="sheet-title">Sort By</div>
            <div className="sheet-sub">Tap same option again to reverse order</div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body">
        <div className={`sort-item ${!sort.col ? 'on' : ''}`} onClick={() => handleClick(null)}>
          <span>Default order</span>
          <span className="dir">{!sort.col ? '✓' : ''}</span>
        </div>
        {SORT_FIELDS[view].map(f => {
          const on = sort.col === f.col;
          return (
            <div key={f.col} className={`sort-item ${on ? 'on' : ''}`} onClick={() => handleClick(f.col)}>
              <span>{f.label}</span>
              <span className="dir">{on ? dirLabel(f.type, sort.dir) : ''}</span>
            </div>
          );
        })}
      </div>
    </SwipeSheet>
  );
};

interface DetailSheetProps {
  open: boolean;
  view: ViewKey;
  mainDealer: MainDealer | null;
  creditDealer: CreditDealer | null;
  hotLead: HotLead | null;
  leadsHeaders: string[];
  onClose: () => void;
}

export const DetailSheet: React.FC<DetailSheetProps> = ({
  open,
  view,
  mainDealer,
  creditDealer,
  hotLead,
  leadsHeaders,
  onClose,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [open, mainDealer, creditDealer, hotLead]);

  const miniStat = (cls: string, lbl: string, val: string | number, wide?: boolean) => (
    <div className={`stat ${cls}${wide ? ' wide' : ''}`}>
      <div className="lbl">{lbl}</div>
      <div className="val">{String(val)}</div>
    </div>
  );

  let title = '';
  let mobile = '';
  let sub = '';
  let content: React.ReactNode = null;
  let footer: React.ReactNode = null;

  if (view === 'main' && mainDealer) {
    let val = 0;
    let qty = 0;
    mainDealer.history.forEach(h => {
      val += Number(h.value) || 0;
      qty += Number(h.qty) || 0;
    });
    const n = mainDealer.history.length;
    const hist = mainDealer.history.slice().sort((a, b) => {
      const x = parseDate(a.date);
      const y = parseDate(b.date);
      return (y ? y.getTime() : 0) - (x ? x.getTime() : 0);
    });

    title = mainDealer.name;
    mobile = mainDealer.mobile;
    sub = [mainDealer.region, mainDealer.state, mainDealer.salesPerson, mainDealer.activeStatus]
      .map(x => x || '-')
      .join(' • ');

    content = (
      <>
        <div className="d-stats">
          {miniStat('s-blue', 'Total Invoices', n)}
          {miniStat('s-green', 'Total Value', inr(val))}
          {miniStat('s-orange', 'Total Quantity', qty)}
          {miniStat('s-purple', 'Avg / Invoice', inr(n ? val / n : 0))}
        </div>
        <div className="sec-title">{`Billing History (${n}) • Latest first`}</div>
        {hist.map((h, idx) => (
          <div key={idx} className="inv">
            <div className="inv-top">
              <div>
                <div className="inv-no">{str(h.product) || '-'}</div>
                <div className="inv-date">{`📅 ${formatDate(h.date)}`}</div>
              </div>
              <div className="inv-amt">{inr(Number(h.value) || 0)}</div>
            </div>
            <div className="tags">
              <span className="tag">{`Segment: ${str(h.partNo) || '-'}`}</span>
              <span className="tag">{`Qty: ${str(h.qty) || '-'}`}</span>
            </div>
          </div>
        ))}
      </>
    );
  } else if (view !== 'main' && creditDealer) {
    const isOd = view === 'overdue';
    const hist = creditDealer.history.slice().sort((a, b) => {
      if (isOd) return b.daysOverdue - a.daysOverdue;
      const x = parseDate(a.date);
      const y = parseDate(b.date);
      return (y ? y.getTime() : 0) - (x ? x.getTime() : 0);
    });

    title = creditDealer.name;
    mobile = creditDealer.mobile;
    sub = [
      creditDealer.region || '-',
      creditDealer.state || '-',
      `Sales Person: ${creditDealer.salesPerson || '-'}`,
    ].join(' • ');
    if (isOd && creditDealer.maxDays > 0) {
      sub += ` • Oldest: ${creditDealer.maxDays} days overdue`;
    }

    content = (
      <>
        <div className="d-stats">
          {miniStat(
            isOd ? 's-red' : 's-pink',
            isOd ? 'Total Overdue' : 'Outstanding',
            inr(creditDealer.totalBalance),
            true
          )}
          {miniStat('s-blue', 'Total Billed', inr(creditDealer.totalBilling))}
          {miniStat('s-orange', 'Total GST', inr(creditDealer.discountValue))}
          {miniStat('s-green', 'Total Received', inr(creditDealer.totalReceived))}
          {miniStat('s-purple', 'Total Invoices', creditDealer.history.length)}
        </div>
        <div className="sec-title">{`Invoices (${hist.length}) • ${isOd ? 'Most overdue first' : 'Latest first'}`}</div>
        {hist.map((h, idx) => {
          const meta = [
            formatDate(h.date),
            h.billingType,
            h.creditDays ? `${h.creditDays} days credit` : '',
          ]
            .filter(Boolean)
            .join(' • ');
          return (
            <div key={idx} className="inv">
              <div className="inv-top">
                <div style={{minWidth: 0}}>
                  <div className="inv-no">{`🧾 ${h.invoiceNo || '-'}`}</div>
                  <div className="inv-date">{`📅 ${meta}`}</div>
                </div>
                <div className="inv-amt" style={{color: h.balance > 0 ? '#c62828' : '#13703f'}}>
                  {inr(h.balance)}
                  <div className="k" style={{textAlign: 'right'}}>
                    Balance
                  </div>
                </div>
              </div>
              <div className="inv-grid">
                <div>
                  <div className="k">Bill Value</div>
                  <div className="v">{inr(h.billValue)}</div>
                </div>
                <div>
                  <div className="k">GST</div>
                  <div className="v">{inr(h.gst)}</div>
                </div>
                <div>
                  <div className="k">Received</div>
                  <div className="v" style={{color: '#1d8a80'}}>
                    {inr(h.received)}
                  </div>
                </div>
                <div>
                  <div className="k">Due Date</div>
                  <div className="v">{formatDate(h.dueDate)}</div>
                </div>
              </div>
              {(!isOd || h.daysOverdue > 0) && (
                <div className="tags">
                  {isOd ? (
                    <span className="tag red">{`🔥 ${h.daysOverdue} days overdue`}</span>
                  ) : (
                    <>
                      <span className="tag">{`🔔 Reminder Start: ${fmtMaybeDate(h.reminderDates)}`}</span>
                      <span className="tag">{`🏷️ Discount End: ${fmtMaybeDate(h.discountEnd)}`}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </>
    );

    if (isOd) {
      footer = (
        <a
          className="btn btn-wa"
          href={`https://wa.me/?text=${encodeURIComponent(buildReminder(creditDealer, hist))}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          💬 Send WhatsApp Reminder
        </a>
      );
    }
  } else if (view === 'leads' && hotLead) {
    title = hotLead.business || hotLead.id || 'Lead';
    const d = hlDigits(hotLead.mobile);
    mobile = d || hotLead.mobile;
    const subParts = [
      hotLead.id,
      [hotLead.city, hotLead.state].filter(Boolean).join(', '),
      hotLead.salesPerson ? `Sales: ${hotLead.salesPerson}` : '',
    ].filter(Boolean);
    sub = subParts.join(' • ');

    content = (
      <>
        {(d || hlIsUrl(hotLead.card) || hlIsUrl(hotLead.markLink)) && (
          <div className="lead-actions">
            {d && (
              <a className="lead-action-btn" href={`tel:${d}`}>
                📞 Call
              </a>
            )}
            {hlIsUrl(hotLead.card) && (
              <a className="lead-action-btn" href={hotLead.card} target="_blank" rel="noopener noreferrer">
                🪪 Visiting Card
              </a>
            )}
            {hlIsUrl(hotLead.markLink) && (
              <a className="lead-action-btn" href={hotLead.markLink} target="_blank" rel="noopener noreferrer">
                ✎ Mark Status
              </a>
            )}
          </div>
        )}

        <div className="lead-info-grid">
          {Array.from({length: 14}, (_, c) => {
            const v = str(hotLead.raw[c]);
            const k = leadsHeaders[c] || `Column ${String.fromCharCode(65 + c)}`;
            let valNode: React.ReactNode = '-';
            if (v) {
              if (c === 1 && hotLead.dateObj) {
                valNode = formatDate(hotLead.dateObj);
              } else if (hlIsUrl(v)) {
                valNode = (
                  <a href={v} target="_blank" rel="noopener noreferrer">
                    Open ↗
                  </a>
                );
              } else {
                valNode = v;
              }
            }
            return (
              <div key={c} className="lead-info">
                <div className="k">{k}</div>
                <div className="v">{valNode}</div>
              </div>
            );
          })}
        </div>

        <div className="sec-title">{`${leadsHeaders[14] || 'Status & Remarks'} (${hotLead.history.length})`}</div>
        <div className="timeline">
          {!hotLead.history.length ? (
            <div className="tl-empty">No follow-up recorded yet.</div>
          ) : (
            hotLead.history.map((e, idx) => (
              <div key={idx} className={`tl-item${e === hotLead.latest ? ' tl-latest' : ''}`}>
                <div className="tl-head">
                  <span className="tl-date">
                    {`🕒 ${e.when || 'Earlier note'}`}
                    {e.dt && <span className="tl-ago">{`(${hlAgo(e.dt)})`}</span>}
                  </span>
                  {e.status && <span className={`lead-status ${hlBadgeClass(e.status)}`}>{e.status}</span>}
                </div>
                {e.remarks.length > 0 && <div className="tl-remark">{e.remarks.join('\n')}</div>}
              </div>
            ))
          )}
        </div>
      </>
    );
  }

  return (
    <SwipeSheet id="detailSheet" open={open} tall onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div style={{minWidth: 0}}>
            <div className="sheet-title">{title}</div>
            {mobile && (
              <div className="sheet-mobile-row">
                <a className="sheet-mobile" href={`tel:${mobile}`}>
                  {`📞 ${mobile}`}
                </a>
              </div>
            )}
            <div className="sheet-sub">{sub}</div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body" ref={bodyRef}>
        {content}
      </div>

      {footer && <div className="sheet-foot">{footer}</div>}
    </SwipeSheet>
  );
};

interface SwitchUserSheetProps {
  open: boolean;
  developerUser: AuthSession;
  switchedUser: AuthSession | null;
  users: AuthSession[];
  loading: boolean;
  error: string | null;
  territoryRules: TerritoryRulesResponse | null;
  onSelectUser: (user: AuthSession | null) => void;
  onRetry: () => void;
  onClose: () => void;
}

export const SwitchUserSheet: React.FC<SwitchUserSheetProps> = ({
  open,
  developerUser,
  switchedUser,
  users,
  loading,
  error,
  territoryRules,
  onSelectUser,
  onRetry,
  onClose,
}) => {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open) setSearch('');
  }, [open]);

  const q = search.trim().toLowerCase();
  const candidates = users.filter(u => {
    if (u.name.toLowerCase() === developerUser.name.toLowerCase()) return false;
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.type.toLowerCase().includes(q)
    );
  });

  return (
    <SwipeSheet id="switchUserSheet" open={open} tall onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div style={{minWidth: 0}}>
            <div className="sheet-title">Switch User View</div>
            <div className="sheet-sub">
              Preview exact dashboard data visible to any Mob_App_Users account
            </div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body">
        <button
          type="button"
          className={`switch-user-row dev-home ${!switchedUser ? 'active' : ''}`}
          onClick={() => onSelectUser(null)}
        >
          <div className="switch-user-avatar dev">{developerUser.name.slice(0, 1).toUpperCase()}</div>
          <div className="switch-user-info">
            <div className="switch-user-top">
              <span className="switch-user-name">{developerUser.name}</span>
              <span className="switch-role-tag dev">{developerUser.type}</span>
            </div>
            <div className="switch-user-scope">🌐 All States Access (Default Developer View)</div>
          </div>
          <span className="switch-user-state">{!switchedUser ? 'Active' : 'Reset'}</span>
        </button>

        <div className="switch-search-wrap">
          <input
            type="text"
            className="switch-search-input"
            placeholder="Search user name, email, or role..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoComplete="off"
          />
          {search && (
            <button
              type="button"
              className="switch-search-clr"
              onClick={() => setSearch('')}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {loading && !users.length ? (
          <div className="switch-empty">Loading Mob_App_Users...</div>
        ) : error && !users.length ? (
          <div className="switch-error-box">
            <div>{error}</div>
            <button type="button" className="btn-reset" onClick={onRetry}>
              Retry
            </button>
          </div>
        ) : candidates.length === 0 ? (
          <div className="switch-empty">No matching user found.</div>
        ) : (
          <div className="switch-user-list">
            {candidates.map(u => {
              const isSelected = switchedUser?.name.toLowerCase() === u.name.toLowerCase();
              const scope = buildUserTerritoryScope(u, territoryRules);
              const isSp = isSalesPersonType(u.type);
              const hasWarning = isSp && scope.ready && scope.summaryLabel === 'No assigned territory';
              return (
                <button
                  key={`${u.name}-${u.email}`}
                  type="button"
                  className={`switch-user-row ${isSelected ? 'active' : ''}`}
                  onClick={() => onSelectUser(u)}
                >
                  <div className="switch-user-avatar">{u.name.slice(0, 1).toUpperCase()}</div>
                  <div className="switch-user-info">
                    <div className="switch-user-top">
                      <span className="switch-user-name">{u.name}</span>
                      <span className={`switch-role-tag ${isSp ? 'sp' : 'dev'}`}>{u.type}</span>
                    </div>
                    <div className="switch-user-email">{u.email}</div>
                    <div className={`switch-user-scope ${hasWarning ? 'warn' : ''}`}>
                      {scope.unrestricted
                        ? '🌐 All States Access'
                        : !scope.ready
                          ? '⏳ Loading territory rules...'
                          : hasWarning
                            ? '⚠️ No assigned territory found in StateWise/DistrictWise'
                            : `📍 ${scope.summaryLabel}`}
                    </div>
                  </div>
                  <span className="switch-user-state">{isSelected ? 'Viewing' : 'Preview ›'}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </SwipeSheet>
  );
};
