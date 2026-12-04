'use client';
// AI agent link: the wallet signs once to get a personal MCP URL; cartridges the agent publishes wait here for the
// developer's own signature.
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useWallet, errText } from '@/lib/client/wallet-context';
import { chainClients } from '@/lib/client/chain-hooks';
import { fromHex } from '@/lib/client/assets';
import { short } from '@/lib/client/arcade';
import { T, useLang } from '@/lib/client/i18n';

interface McpLink { url: string; key: string; address: string }
interface Draft { id: string; name: string; price: string; supply: number; size: number; sha256: string; rom: string }
const KEY = 'tape6502.mcp';

const readLink = (): McpLink | null => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') as McpLink | null; } catch { return null; } };

export function AgentLink({ onTry, onEdit }: { onTry(name: string, rom: Uint8Array): void; onEdit(source: string): void }) {
  const { connect } = useWallet();
  const { t } = useLang();
  const [link, setLink] = useState<McpLink | null>(readLink);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [err, setErr] = useState('');
  const [hint, setHint] = useState('');
  const [copied, setCopied] = useState(false);
  const [published, setPublished] = useState<{ id: number; name: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, [string, string]>>({});
  const note = (id: string, msg: string, cls = '') => setNotes((n) => ({ ...n, [id]: [msg, cls] }));

  const forget = useCallback(() => { localStorage.removeItem(KEY); setLink(null); setDrafts(null); }, []);
  useEffect(() => {
    if (!link) return;
    let live = true, timer = 0;
    const poll = async () => {
      if (!document.hidden) {
        const r = await fetch(`/mcp/drafts/${link.key}`).catch(() => null);
        if (!live) return;
        if (r?.status === 404) return forget();
        if (r?.ok) setDrafts(((await r.json()) as { drafts: Draft[] }).drafts);
      }
      if (live) timer = window.setTimeout(poll, 4000);
    };
    poll();
    return () => { live = false; clearTimeout(timer); };
  }, [link, forget]);

  const create = async () => {
    setErr('');
    try {
      const w = await connect(), time = Date.now();
      const signature = await w.signer.signMessage(`Tape6502 Studio: create my MCP link\nWallet: ${w.address}\nTime: ${time}`);
      const r = await fetch('/mcp/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ address: w.address, time, signature }) });
      const j = await r.json() as McpLink & { error?: string };
      if (!r.ok) throw new Error(j.error);
      localStorage.setItem(KEY, JSON.stringify(j)); setLink(j); setDrafts(null);
    } catch (e) { setErr(errText(e)); }
  };

  const draftUrl = (d: Draft) => `/mcp/drafts/${link!.key}/${d.id}`;
  const act = async (d: Draft, a: 'try' | 'edit' | 'publish' | 'discard') => {
    try {
      if (a === 'try') onTry(d.name, fromHex(d.rom));
      if (a === 'edit') onEdit(((await (await fetch(draftUrl(d))).json()) as { source: string }).source);
      if (a === 'discard') { await fetch(draftUrl(d), { method: 'DELETE' }); setDrafts((l) => l?.filter((x) => x.id !== d.id) ?? null); }
      if (a === 'publish') {
        const w = await connect();
        if (w.address.toLowerCase() !== link!.address.toLowerCase()) throw new Error(t('Switch to the wallet this link belongs to.', '请切换到此链接所属的钱包。'));
        note(d.id, t('Confirm in your wallet…', '请在钱包中确认…'));
        const { store } = await chainClients();
        const id = await store.publish(w, d.name, fromHex(d.rom), d.price, d.supply);
        await fetch(draftUrl(d), { method: 'DELETE' });
        setDrafts((l) => l?.filter((x) => x.id !== d.id) ?? null);
        setPublished({ id, name: d.name });
      }
    } catch (e) { note(d.id, errText(e), 'bad'); }
  };

  const copy = async (text: string) => { await navigator.clipboard.writeText(text).catch(() => {}); };
  const conn = async (k: 'claude' | 'chatgpt' | 'cc') => {
    if (!link) return;
    if (k === 'cc') { await copy(`claude mcp add --transport http tape6502 ${link.url}`); return setHint(t('Command copied. Paste it in your terminal.', '命令已复制，请粘贴到终端。')); }
    await copy(link.url);
    window.open(k === 'claude' ? 'https://claude.ai/customize/connectors' : 'https://chatgpt.com/plugins', '_blank', 'noopener');
    setHint(k === 'claude'
      ? t('Link copied. In Claude, press + Add, then Add custom connector, name it Tape6502 and paste the link. Free plans allow one custom connector.', '链接已复制。在 Claude 中点击 + Add → Add custom connector，命名为 Tape6502 并粘贴链接。免费版只能添加一个自定义连接器。')
      : t('Link copied. In ChatGPT, press +, then Add custom MCP server, name it Tape6502, paste the link and set authentication to none.', '链接已复制。在 ChatGPT 中点击 + → Add custom MCP server，命名为 Tape6502，粘贴链接，认证选择无。'));
  };

  return (
    <section className="agent" aria-labelledby="agentH" id="agent">
      <h2 className="h3" id="agentH"><T k="agentH">Build with an AI agent</T></h2>
      <p><T k="agentLine">Connect your wallet to get your MCP link. Your agent writes and tests on the real chip; you sign what goes on sale.</T></p>
      <div className="bar">
        <button type="button" className={`btn ${link ? 'btn-2' : 'btn-1'} btn-s`} onClick={create}>{link ? t('Change wallet', '更换钱包') : t('Connect wallet', '连接钱包')}</button>
        <a className="btn btn-2 btn-s" href="/assets/devkit/SKILL.md" download="SKILL.md"><T k="dlSkill">Download SKILL.md</T></a>
      </div>
      {err && <p className="fine bad" role="alert">{err}</p>}
      {link && (
        <div className="linked">
          <div className="mcp-url">
            <input readOnly value={link.url} aria-label="Your MCP link" spellCheck={false} onFocus={(e) => e.target.select()} />
            <button type="button" className="btn btn-2 btn-s" onClick={async () => { await copy(link.url); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? t('Copied', '已复制') : t('Copy', '复制')}</button>
          </div>
          <p className="fine">{t(`Linked to ${short(link.address)}. Keep this link private: anyone with it can send cartridges to your Studio.`, `已关联 ${short(link.address)}。请勿公开此链接：持有者可以向你的 Studio 发送卡带。`)}</p>
          <div className="conn" role="group" aria-label="Add to your AI app">
            <button type="button" className="btn btn-2 btn-s" onClick={() => conn('claude')}><T k="toClaude">Add to Claude</T></button>
            <button type="button" className="btn btn-2 btn-s" onClick={() => conn('chatgpt')}><T k="toGpt">Add to ChatGPT</T></button>
            <a className="btn btn-2 btn-s" href={`cursor://anysphere.cursor-deeplink/mcp/install?name=tape6502&config=${btoa(JSON.stringify({ url: link.url }))}`} onClick={() => setHint(t('Opening Cursor. If nothing happens, install it first.', '正在打开 Cursor。如果没有反应，请先安装。'))}><T k="toCursor">Add to Cursor</T></a>
            <a className="btn btn-2 btn-s" href={`vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'tape6502', type: 'http', url: link.url }))}`} onClick={() => setHint(t('Opening VS Code. If nothing happens, install it first.', '正在打开 VS Code。如果没有反应，请先安装。'))}><T k="toVscode">Add to VS Code</T></a>
            <button type="button" className="btn btn-2 btn-s" onClick={() => conn('cc')}><T k="toCC">Copy Claude Code command</T></button>
          </div>
          <p className="fine" aria-live="polite">
            {hint || t('Cursor and VS Code open with the link filled in. For Claude and ChatGPT, the button copies the link and opens the page to paste it.', 'Cursor 和 VS Code 会自动填入链接。Claude 和 ChatGPT 的按钮会复制链接并打开粘贴页面。')}
          </p>
          {published && <p className="fine ok" role="status">{t(`Published "${published.name}" as cartridge #${published.id}. You receive 85% of every sale.`, `「${published.name}」已上架，编号 #${published.id}。每笔销售你获得 85%。`)} <Link href={`/store/${published.id}`}>{t('Open it in the store', '在商店中查看')}</Link></p>}
          <h3 className="h4"><T k="waiting">Waiting for your signature</T></h3>
          <ul className="drafts">
            {drafts?.length ? drafts.slice().reverse().map((d) => (
              <li key={d.id}>
                <span className="d-name">{d.name}</span>
                <button type="button" className="btn btn-2 btn-s" onClick={() => act(d, 'try')}>{t('Try', '试玩')}</button>
                <button type="button" className="btn btn-2 btn-s" onClick={() => act(d, 'edit')}>{t('Edit', '编辑')}</button>
                <button type="button" className="btn btn-1 btn-s" onClick={() => act(d, 'publish')}>{t('Publish', '上架')}</button>
                <button type="button" className="btn btn-2 btn-s" onClick={() => act(d, 'discard')}>{t('Discard', '丢弃')}</button>
                <span className="d-meta">{d.size.toLocaleString()} bytes · {+d.price ? `${d.price} OKB` : t('free', '免费')} · {d.supply ? `${d.supply.toLocaleString()} ${t('copies', '份')}` : t('unlimited', '不限量')} · sha256 {d.sha256.slice(0, 12)}</span>
                {notes[d.id] && <span className={`d-st ${notes[d.id][1]}`} aria-live="polite">{notes[d.id][0]}</span>}
              </li>
            )) : <li className="empty">{drafts ? t('Nothing yet. When your agent calls publish_cartridge, the game shows up here.', '暂无。AI 助手调用 publish_cartridge 后，游戏会出现在这里。') : t('Loading…', '加载中…')}</li>}
          </ul>
        </div>
      )}
    </section>
  );
}
