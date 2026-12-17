import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {
  Check,
  ChevronDown,
  Loader2,
  Mail,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import type {AuthSession, MobAppUser} from '../types/dashboard';
import {COMPANY_NAME} from '../utils/dashboard';

const COMPANY_LOGO_URL =
  'https://istibrmttwqwobvjepwh.supabase.co/storage/v1/object/public/Banner/Glossy%20Green%20Bull%20B%20Logo.png';

const LOGIN_PRODUCTS: Array<{id: string; name: string; theme: 'green' | 'blue'; src: string}> = [
  {id: 'sprayer-green', name: 'Power Sprayer', theme: 'green', src: '/src/assets/images/prod_sprayer_green.jpg'},
  {id: 'water-pump-blue', name: 'Water Pump', theme: 'blue', src: '/src/assets/images/prod_water_pump_blue.jpg'},
  {id: 'power-tiller-green', name: 'Power Tiller', theme: 'green', src: '/src/assets/images/prod_power_tiller_green.jpg'},
  {id: 'engine-pump-blue', name: 'Engine Pump', theme: 'blue', src: '/src/assets/images/prod_engine_pump_blue.jpg'},
  {id: 'chainsaw-green', name: 'Chainsaw', theme: 'green', src: '/src/assets/images/prod_chainsaw_green.jpg'},
  {id: 'brush-cutter-blue', name: 'Brush Cutter', theme: 'blue', src: '/src/assets/images/prod_brush_cutter_blue.jpg'},
  {id: 'sprayer-blue', name: 'Power Sprayer', theme: 'blue', src: '/src/assets/images/prod_sprayer_blue.jpg'},
  {id: 'water-pump-green', name: 'Water Pump', theme: 'green', src: '/src/assets/images/prod_water_pump_green.jpg'},
  {id: 'power-tiller-blue', name: 'Power Tiller', theme: 'blue', src: '/src/assets/images/prod_power_tiller_blue.jpg'},
  {id: 'engine-pump-green', name: 'Engine Pump', theme: 'green', src: '/src/assets/images/prod_engine_pump_green.jpg'},
  {id: 'chainsaw-blue', name: 'Chainsaw', theme: 'blue', src: '/src/assets/images/prod_chainsaw_blue.jpg'},
  {id: 'brush-cutter-green', name: 'Brush Cutter', theme: 'green', src: '/src/assets/images/prod_brush_cutter_green.jpg'},
];

interface LoginPageProps {
  onLoginSuccess: (session: AuthSession) => void;
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(raw.trim().slice(0, 140) || `Server error (${res.status})`);
  }
}

export const LoginPage: React.FC<LoginPageProps> = ({onLoginSuccess}) => {
  const [users, setUsers] = useState<MobAppUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedName, setSelectedName] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [sentEmailMask, setSentEmailMask] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const otpBoxRefs = useRef<Array<HTMLInputElement | null>>([]);
  const sendSeqRef = useRef(0);

  const otp = otpDigits.join('');

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await fetch('/api/auth/users', {cache: 'no-store'});
      const json = await parseApiJson<{users?: MobAppUser[]; error?: string}>(res);
      if (!res.ok || !json.users) {
        throw new Error(json.error || `Failed to load users (${res.status})`);
      }
      setUsers(json.users);
    } catch (err) {
      setUsersError(err instanceof Error ? err.message : 'Unable to load Mob_App_Users.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown(prev => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDropdownOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, {passive: true});
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [dropdownOpen]);

  const handleChooseName = (name: string) => {
    sendSeqRef.current++;
    setSelectedName(name);
    setDropdownOpen(false);
    setOtpDigits(['', '', '', '', '', '']);
    setOtpSent(false);
    setSentEmailMask('');
    setSendingOtp(false);
    setErrorMsg(null);
    setCooldown(0);
  };

  const triggerSendOtp = useCallback(async () => {
    if (!selectedName) {
      setErrorMsg('Please select your name first.');
      return;
    }
    const seq = ++sendSeqRef.current;
    setSendingOtp(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: selectedName}),
      });
      const json = await parseApiJson<{
        success?: boolean;
        message?: string;
        maskedEmail?: string;
        error?: string;
      }>(res);

      if (seq !== sendSeqRef.current) return;

      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Could not send OTP.');
      }

      setOtpSent(true);
      setSentEmailMask(json.maskedEmail || 'your email');
      setCooldown(30);
      window.setTimeout(() => otpBoxRefs.current[0]?.focus(), 160);
    } catch (err) {
      if (seq !== sendSeqRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      if (seq === sendSeqRef.current) {
        setSendingOtp(false);
      }
    }
  }, [selectedName]);

  const handleBoxChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (errorMsg) setErrorMsg(null);

    if (!clean) {
      setOtpDigits(prev => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const start = clean.length >= 6 ? 0 : idx;
      const chars = clean.slice(0, 6 - start).split('');
      setOtpDigits(prev => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          next[start + offset] = ch;
        });
        return next;
      });
      const focusIdx = Math.min(5, start + chars.length - 1);
      otpBoxRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits(prev => {
      const next = [...prev];
      next[idx] = clean;
      return next;
    });
    if (idx < 5) {
      otpBoxRefs.current[idx + 1]?.focus();
    }
  };

  const handleBoxKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[idx]) {
        e.preventDefault();
        setOtpDigits(prev => {
          const next = [...prev];
          next[idx] = '';
          return next;
        });
      } else if (idx > 0) {
        e.preventDefault();
        setOtpDigits(prev => {
          const next = [...prev];
          next[idx - 1] = '';
          return next;
        });
        otpBoxRefs.current[idx - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      otpBoxRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      e.preventDefault();
      otpBoxRefs.current[idx + 1]?.focus();
    }
  };

  const handleBoxPaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    if (errorMsg) setErrorMsg(null);
    const start = pasted.length >= 6 ? 0 : idx;
    const chars = pasted.slice(0, 6 - start).split('');
    setOtpDigits(prev => {
      const next = [...prev];
      chars.forEach((ch, offset) => {
        next[start + offset] = ch;
      });
      return next;
    });
    const focusIdx = Math.min(5, start + chars.length - 1);
    otpBoxRefs.current[focusIdx]?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedName) {
      setErrorMsg('Please select your name first.');
      return;
    }
    if (!otpSent) {
      await triggerSendOtp();
      return;
    }
    if (otp.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP sent to your email.');
      return;
    }

    setVerifying(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({name: selectedName, otp}),
      });
      const json = await parseApiJson<{
        success?: boolean;
        error?: string;
        user?: {name: string; email: string; maskedEmail: string; type: string};
      }>(res);

      if (!res.ok || !json.success || !json.user) {
        throw new Error(json.error || 'Invalid or expired OTP.');
      }

      onLoginSuccess({
        name: json.user.name,
        email: json.user.email,
        maskedEmail: json.user.maskedEmail,
        type: json.user.type,
        loggedInAt: new Date().toISOString(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-ambient-circle login-ambient-a" aria-hidden="true" />
      <div className="login-ambient-circle login-ambient-b" aria-hidden="true" />

      <motion.div
        className="login-frame"
        initial={{opacity: 0, y: 18}}
        animate={{opacity: 1, y: 0}}
        transition={{duration: 0.38, ease: [0.16, 1, 0.3, 1]}}
      >
        <div className="login-hero">
          <div className="login-hero-glow login-hero-glow-1" aria-hidden="true" />
          <div className="login-hero-glow login-hero-glow-2" aria-hidden="true" />

          <div className="login-brand-row">
            <div className="login-brand-logo">
              {!logoFailed ? (
                <img
                  src={COMPANY_LOGO_URL}
                  alt="Bonhoeffer Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <span>B</span>
              )}
            </div>
            <div className="login-brand-text">
              <span className="login-brand-name">Bonhoeffer | Mechnova</span>
              <span className="login-brand-sub">{COMPANY_NAME}</span>
            </div>
          </div>

          <div className="login-greeting">
            <h1>
              Hello
              <br />
              Sign in!
            </h1>
            <p>Authorized team login with 6-digit email OTP</p>
          </div>
        </div>

        <div className="login-sheet">
          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <div className="login-field-group" ref={dropdownRef}>
              <label htmlFor="loginUserDropdown" className="login-label">
                User Name
              </label>

              <div className={`login-dropdown-box ${dropdownOpen ? 'open' : ''}`}>
                <button
                  id="loginUserDropdown"
                  type="button"
                  className={`login-dropdown-trigger ${selectedName ? 'has-val' : ''} ${dropdownOpen ? 'open' : ''}`}
                  onClick={() => {
                    if (!usersLoading && !verifying) setDropdownOpen(prev => !prev);
                  }}
                  aria-haspopup="listbox"
                  aria-expanded={dropdownOpen}
                  disabled={usersLoading || verifying}
                >
                  <User className="login-field-icon" size={18} />
                  <span className={`login-dropdown-value ${!selectedName ? 'placeholder' : ''}`}>
                    {usersLoading ? 'Loading users...' : selectedName || 'Select your name'}
                  </span>
                  <span className="login-input-trail">
                    {usersLoading ? (
                      <Loader2 className="login-spin" size={17} />
                    ) : (
                      <ChevronDown size={18} className={`login-chevron ${dropdownOpen ? 'rot' : ''}`} />
                    )}
                  </span>
                </button>

                <AnimatePresence>
                  {dropdownOpen && (
                    <motion.div
                      className="login-dropdown-menu"
                      role="listbox"
                      aria-label="Select your name"
                      initial={{opacity: 0, y: -6, scale: 0.98}}
                      animate={{opacity: 1, y: 0, scale: 1}}
                      exit={{opacity: 0, y: -6, scale: 0.98}}
                      transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
                    >
                      <div className="login-dropdown-header" aria-disabled="true">
                        Select your name
                      </div>
                      <div className="login-dropdown-scroll">
                        {users.map(u => {
                          const isSelected = selectedName === u.name;
                          return (
                            <button
                              key={u.name}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              className={`login-dropdown-item ${isSelected ? 'selected' : ''}`}
                              onClick={() => handleChooseName(u.name)}
                            >
                              <span className="login-dropdown-item-name">{u.name}</span>
                              {isSelected && <Check size={15} strokeWidth={2.8} className="login-dropdown-check" />}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {usersError && (
                <div className="login-inline-warn">
                  <span>{usersError}</span>
                  <button type="button" className="login-text-btn" onClick={loadUsers}>
                    Retry
                  </button>
                </div>
              )}
            </div>

            <AnimatePresence initial={false}>
              {selectedName && !otpSent && (
                <motion.div
                  key="send-otp-step"
                  initial={{opacity: 0, y: 10}}
                  animate={{opacity: 1, y: 0}}
                  exit={{opacity: 0, y: -6}}
                  transition={{duration: 0.22, ease: [0.16, 1, 0.3, 1]}}
                >
                  <button
                    type="button"
                    className="login-submit-btn"
                    onClick={triggerSendOtp}
                    disabled={sendingOtp}
                  >
                    {sendingOtp ? (
                      <>
                        <Loader2 className="login-spin" size={18} />
                        <span>Sending OTP...</span>
                      </>
                    ) : (
                      <>
                        <Send size={16} />
                        <span>SEND OTP</span>
                      </>
                    )}
                  </button>
                </motion.div>
              )}

              {selectedName && otpSent && (
                <motion.div
                  key="otp-verify-step"
                  initial={{opacity: 0, height: 0, y: 8}}
                  animate={{opacity: 1, height: 'auto', y: 0}}
                  exit={{opacity: 0, height: 0, y: -4}}
                  transition={{duration: 0.28, ease: [0.16, 1, 0.3, 1]}}
                  style={{overflow: 'hidden'}}
                >
                  <div className="login-otp-panel">
                    <div className="login-email-banner">
                      <Mail size={16} className="login-email-ic" />
                      <div className="login-email-copy">
                        <span className="login-email-role">OTP Sent</span>
                        <span className="login-email-mask">
                          {`6-digit OTP sent to ${sentEmailMask}`}
                        </span>
                      </div>
                    </div>

                    <div className="login-field-group" style={{marginTop: 18}}>
                      <div className="login-label-row">
                        <label htmlFor="loginOtpBox0" className="login-label">
                          Enter 6-Digit OTP
                        </label>
                        <button
                          type="button"
                          className="login-resend-btn"
                          disabled={sendingOtp || cooldown > 0}
                          onClick={triggerSendOtp}
                        >
                          <RefreshCw size={12} className={sendingOtp ? 'login-spin' : ''} />
                          {sendingOtp
                            ? 'Sending...'
                            : cooldown > 0
                              ? `Resend in ${cooldown}s`
                              : 'Resend OTP'}
                        </button>
                      </div>

                      <div className="login-otp-boxes" role="group" aria-label="6-digit OTP">
                        <div className="login-otp-group">
                          {[0, 1, 2].map(idx => (
                            <input
                              key={idx}
                              ref={el => {
                                otpBoxRefs.current[idx] = el;
                              }}
                              id={`loginOtpBox${idx}`}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                              maxLength={6}
                              aria-label={`OTP digit ${idx + 1}`}
                              className={`login-otp-box num ${otpDigits[idx] ? 'filled' : ''}`}
                              value={otpDigits[idx]}
                              onChange={e => handleBoxChange(idx, e.target.value)}
                              onKeyDown={e => handleBoxKeyDown(idx, e)}
                              onPaste={e => handleBoxPaste(idx, e)}
                              onFocus={e => e.currentTarget.select()}
                              disabled={verifying}
                            />
                          ))}
                        </div>
                        <div className="login-otp-group">
                          {[3, 4, 5].map(idx => (
                            <input
                              key={idx}
                              ref={el => {
                                otpBoxRefs.current[idx] = el;
                              }}
                              id={`loginOtpBox${idx}`}
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              autoComplete="off"
                              maxLength={6}
                              aria-label={`OTP digit ${idx + 1}`}
                              className={`login-otp-box num ${otpDigits[idx] ? 'filled' : ''}`}
                              value={otpDigits[idx]}
                              onChange={e => handleBoxChange(idx, e.target.value)}
                              onKeyDown={e => handleBoxKeyDown(idx, e)}
                              onPaste={e => handleBoxPaste(idx, e)}
                              onFocus={e => e.currentTarget.select()}
                              disabled={verifying}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="login-submit-btn"
                      disabled={otp.length !== 6 || verifying || sendingOtp}
                    >
                      {verifying ? (
                        <>
                          <Loader2 className="login-spin" size={18} />
                          <span>Verifying OTP...</span>
                        </>
                      ) : (
                        <span>SIGN IN</span>
                      )}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {errorMsg && (
              <div className="login-error-box" role="alert">
                {errorMsg}
              </div>
            )}
          </form>

          <div className="login-bottom-wrap">
            <div className="login-products-showcase">
              <div className="login-products-caption">
                <span className="login-products-tag">Bonhoeffer &amp; Mechnova Range</span>
              </div>

              <div className="login-products-marquee" aria-label="Bonhoeffer and Mechnova products">
                <div className="login-products-track">
                  <div className="login-products-set">
                    {LOGIN_PRODUCTS.map(item => (
                      <div key={item.id} className={`login-product-card theme-${item.theme}`} title={item.name}>
                        <img src={item.src} alt={item.name} referrerPolicy="no-referrer" />
                      </div>
                    ))}
                  </div>
                  <div className="login-products-set" aria-hidden="true">
                    {LOGIN_PRODUCTS.map(item => (
                      <div key={`${item.id}-dup`} className={`login-product-card theme-${item.theme}`}>
                        <img src={item.src} alt="" referrerPolicy="no-referrer" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="login-foot">
              <span>@2026 Bonhoeffer Machines. All rights reserved</span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
