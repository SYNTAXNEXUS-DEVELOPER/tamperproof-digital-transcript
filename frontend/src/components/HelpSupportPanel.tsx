import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HelpCircle, MessageSquarePlus, Send } from 'lucide-react';
import { supportService } from '../api/services';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { SupportTicketItem } from '../types';
import { formatTimestamp } from '../utils/format';
import { Button, InputField } from './ui';

const FAQS = [
  {
    q: 'How are digital transcripts protected against tampering?',
    a: 'Every issued transcript PDF is embedded with a high-resolution verification QR code and cryptographically signed using an institutional RSA-3072 X.509 certificate (PAdES). Any post-issuance modification invalidates the signature.',
  },
  {
    q: 'How does an external institution verify a transcript?',
    a: 'Scan the QR code on the transcript or visit the Public Verification Portal, enter the short Verification ID (e.g. VT-XXXX-XXXX-XXXX), and optionally upload the PDF to verify its embedded cryptographic signature.',
  },
  {
    q: 'What if I lose access to my 2FA authenticator app?',
    a: 'Use one of your single-use recovery codes on the MFA verification screen, or contact the Super Administrator to rotate your MFA authenticator setup.',
  },
];

export const HelpSupportPanel: React.FC = () => {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const requestedTicket = searchParams.get('ticket') || '';
  const isSupportAdmin = ['SUPER_ADMIN', 'REGISTRY_OFFICER', 'REGISTRAR'].includes(user?.role || '');

  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [selected, setSelected] = useState<SupportTicketItem | null>(null);
  const [category, setCategory] = useState('TRANSCRIPT');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supportService
      .listTickets()
      .then((list) => {
        setTickets(list);
        if (requestedTicket) {
          const match = list.find(
            (t) => t.ticket_ref.toLowerCase() === requestedTicket.toLowerCase() || t.id === requestedTicket
          );
          if (match) {
            setSelected(match);
            void supportService.getTicket(match.id).then((fresh) => {
              setSelected(fresh);
              window.dispatchEvent(new Event('vt:refresh-notifications'));
            }).catch(() => {});
            window.setTimeout(() => {
              detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 150);
            return;
          }
        }
        if (list[0]) setSelected(list[0]);
      })
      .catch(() => {});
  }, [requestedTicket]);

  const handleSelectTicket = (t: SupportTicketItem) => {
    setSelected(t);
    void supportService.getTicket(t.id).then((fresh) => {
      setSelected(fresh);
      window.dispatchEvent(new Event('vt:refresh-notifications'));
    }).catch(() => {});
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await supportService.createTicket({ category, subject, description });
      setTickets((prev) => [created, ...prev]);
      setSelected(created);
      setSubject('');
      setDescription('');
      toast.success(`Support ticket ${created.ticket_ref} submitted.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create support ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    setBusy(true);
    try {
      const updated = await supportService.reply(selected.id, replyText.trim());
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelected(updated);
      setReplyText('');
      toast.success('Reply sent.');
      window.dispatchEvent(new Event('vt:refresh-notifications'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (ticketId: string, status: string) => {
    setBusy(true);
    try {
      const updated = await supportService.updateStatus(ticketId, status);
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setSelected(updated);
      toast.success(`Ticket ${updated.ticket_ref} marked as ${status}.`);
      window.dispatchEvent(new Event('vt:refresh-notifications'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update ticket status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      {/* FAQs */}
      <div className="pt-panel stack-md">
        <div className="row-center">
          <HelpCircle size={18} color="#7c4a24" />
          <h2 className="headline-sm" style={{ margin: 0 }}>Help Documentation &amp; Frequently Asked Questions</h2>
        </div>
        <div className="stack-sm">
          {FAQS.map((f) => (
            <div key={f.q} style={{ padding: '10px 12px', borderRadius: 8, background: '#faf4ea', border: '1px solid #eadfce' }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{f.q}</div>
              <div className="body-sm" style={{ marginTop: 4 }}>{f.a}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Submit Ticket */}
      <div className="pt-panel stack-md">
        <div className="row-center">
          <MessageSquarePlus size={18} color="#7c4a24" />
          <h2 className="headline-sm" style={{ margin: 0 }}>Submit a Support Request</h2>
        </div>
        <form onSubmit={handleCreate} className="stack-md">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div className="vt-field">
              <label className="vt-label" htmlFor="sup-cat">
                Issue Category <span style={{ color: '#b91c1c' }}>*</span>
              </label>
              <select id="sup-cat" className="vt-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="TRANSCRIPT">Transcript Request</option>
                <option value="ACCOUNT">Account &amp; Login</option>
                <option value="RESULTS">Academic Results</option>
                <option value="VERIFICATION">QR &amp; Verification</option>
                <option value="TECHNICAL">Technical Issue</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <InputField
              label="Subject"
              required
              placeholder="Brief summary of your issue"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="vt-field">
            <label className="vt-label" htmlFor="sup-desc">
              Description <span style={{ color: '#b91c1c' }}>*</span>
            </label>
            <textarea
              id="sup-desc"
              required
              rows={3}
              className="vt-textarea"
              placeholder="Provide details, reference numbers, or error messages..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <Button type="submit" variant="primary" loading={busy}>
              Submit Support Ticket
            </Button>
          </div>
        </form>
      </div>

      {/* Ticket History & Conversation */}
      <div className="pt-panel stack-md">
        <h2 className="headline-sm" style={{ margin: 0 }}>
          {isSupportAdmin ? 'All Institutional Support Tickets' : 'My Support Tickets'} ({tickets.length})
        </h2>
        {tickets.length === 0 ? (
          <p className="body-sm">No support tickets submitted yet.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
            <div className="pt-table-wrap">
              <table className="pt-table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Subject</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tickets.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => handleSelectTicket(t)}
                      style={{ cursor: 'pointer', backgroundColor: selected?.id === t.id ? '#fbf4e8' : undefined }}
                    >
                      <td className="mono-sm" style={{ fontWeight: 700 }}>{t.ticket_ref}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{t.subject}</div>
                        <div className="body-sm" style={{ fontSize: 11 }}>{t.user_name} • {t.category}</div>
                      </td>
                      <td><span className="pt-chip pt-chip-tan">{t.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selected && (
              <div ref={detailRef} className="stack-md" style={{ padding: 14, border: '1px solid #eadfce', borderRadius: 10, background: '#fffcf8' }}>
                <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div className="mono-sm" style={{ fontWeight: 700 }}>{selected.ticket_ref}</div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{selected.subject}</div>
                    <div className="body-sm">By {selected.user_name} ({selected.user_email}) • {formatTimestamp(selected.created_at)}</div>
                  </div>
                  {isSupportAdmin && (
                    <select
                      className="vt-select"
                      style={{ width: 'auto' }}
                      value={selected.status}
                      onChange={(e) => handleStatusChange(selected.id, e.target.value)}
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN_PROGRESS</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  )}
                </div>
                <div style={{ padding: 10, background: '#f7efe3', borderRadius: 8, fontSize: 13 }}>
                  {selected.description}
                </div>
                <div className="stack-sm">
                  {selected.messages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: m.is_staff_reply ? '#eef6ee' : '#ffffff',
                        border: '1px solid #e5d8c8',
                        fontSize: 12.5,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 11.5 }}>
                        {m.sender_name} ({m.sender_role}) • {formatTimestamp(m.created_at)}
                      </div>
                      <div style={{ marginTop: 3 }}>{m.message}</div>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleReply} className="row-center" style={{ gap: 8 }}>
                  <input
                    className="vt-input"
                    style={{ flex: 1 }}
                    placeholder="Write a reply..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    required
                  />
                  <Button type="submit" variant="primary" size="sm" loading={busy}>
                    <Send size={13} /> Reply
                  </Button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
