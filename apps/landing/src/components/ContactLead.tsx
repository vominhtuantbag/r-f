import { useState, type FormEvent } from 'react';
import { submitLandingLead } from '../data/cms';
import { useLandingCms } from '../data/CmsContext';
import './ContactLead.css';

export function ContactLead() {
  const { brandName, source } = useLandingCms();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'ok' | 'err'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('saving');
    setError('');
    try {
      await submitLandingLead({ name, email, phone, message, topic: 'landing_contact' });
      setStatus('ok');
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (err) {
      setStatus('err');
      setError(err instanceof Error ? err.message : 'Không gửi được liên hệ');
    }
  }

  return (
    <section className="section contact-lead" id="lien-he">
      <div className="container contact-lead__grid">
        <div>
          <p className="section-kicker">Liên hệ</p>
          <h2 className="section-title">Gửi yêu cầu đến {brandName}</h2>
          <p className="muted">
            Form này tạo lead trên Admin (Hỗ trợ) theo thời gian thực khi hệ thống live.
            {source === 'fallback'
              ? ' Hiện đang dùng dữ liệu dự phòng — cấu hình Supabase để đồng bộ.'
              : null}
          </p>
        </div>
        <form className="contact-lead__form" onSubmit={(e) => void onSubmit(e)}>
          <label>
            Họ và tên
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@email.com"
            />
          </label>
          <label>
            Số điện thoại
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="09…" />
          </label>
          <label>
            Nội dung
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              required
            />
          </label>
          {error ? <p className="contact-lead__err">{error}</p> : null}
          {status === 'ok' ? (
            <p className="contact-lead__ok">Đã gửi thành công. Đội ngũ sẽ phản hồi sớm.</p>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={status === 'saving'}>
            {status === 'saving' ? 'Đang gửi…' : 'Gửi liên hệ'}
          </button>
        </form>
      </div>
    </section>
  );
}
