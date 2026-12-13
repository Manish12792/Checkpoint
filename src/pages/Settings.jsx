import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Link2, Pencil, ArrowLeft, LogOut } from 'lucide-react';
import { calculateAge } from '../utils/age';
import { updateUserProfile, logoutUser } from '../api/auth';
import { compressImageFile } from '../utils/image';
import './Settings.css';

const AVATAR_COLORS = [
  'linear-gradient(135deg, #8b5cf6, #ec4899)',
  'linear-gradient(135deg, #06b6d4, #22d3ee)',
  'linear-gradient(135deg, #f59e0b, #fbbf24)',
  'linear-gradient(135deg, #ef4444, #f87171)',
  'linear-gradient(135deg, #10b981, #34d399)',
  'linear-gradient(135deg, #ec4899, #f472b6)',
  'linear-gradient(135deg, #3b82f6, #60a5fa)',
  'linear-gradient(135deg, #f97316, #fb923c)',
];

export default function SettingsPage({ user, saveUser }) {
  const navigate = useNavigate();
  const [editing,setEditing] = useState('');
  const [draft,setDraft] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');

  if (!user) return null;
  const values = {
    displayName:user.displayName || user.username || '', username:user.username || '', birthDate:user.birthDate || '',
    avatarColor:user.avatarColor || AVATAR_COLORS[0],
    avatar:user.avatar ?? user.pfp ?? user.avatarUrl ?? '',
    showMatureContent:!!user.showMatureContent
  };
  const fields = [['displayName','Display name'],['username','Public UID'],['birthDate','Date of birth'],
    ...(calculateAge(values.birthDate)>=18 ? [['showMatureContent','Show mature content (18+)']] : []),
    ['avatarColor','Avatar color'],['avatar','Profile picture']];
  function begin(field) {
    setEditing(field); setDraft(values[field]); setError(''); setNotice('');
  }
  async function save(event,label) {
    event.preventDefault();
    const patch = { [editing]:typeof draft === 'string' ? draft.trim() : draft };
    if (editing==='username' && !/^[A-Za-z0-9_]{3,20}$/.test(patch.username)) {
      setError('Use 3?20 letters, numbers or underscores.'); return;
    }
    if (editing==='displayName' && !patch.displayName) {setError('Enter a display name.');return;}
    if (editing==='username' && !user.displayName) patch.displayName=user.username || patch.username;
    if (editing==='birthDate' && calculateAge(draft)<18) patch.showMatureContent=false;
    if (editing==='avatar') patch.pfp=patch.avatar;
    setBusy(true); setError('');
    try {
      await updateUserProfile(user.uid,patch);
      saveUser({...user,...patch});
      setEditing(''); setNotice(label+' updated.');
    } catch (err) {
      setError(err.code==='permission-denied' ? 'Firebase denied this update. Check the account permissions and deployed Firestore rules.' : err.message || 'Could not save this change.');
    } finally { setBusy(false); }
  }

  const handleLogout = async () => {
    try {
      await logoutUser();
      navigate('/');
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearData = async () => {
    if (window.confirm('Are you sure? Log out completely?')) {
      await handleLogout();
    }
  };

  return (
    <div className="page">
      <div className="container container--narrow">
        <div className="page-header">
          <button className="btn btn--ghost" onClick={() => navigate(-1)} style={{ marginBottom: 8 }}>
            <ArrowLeft size={16} /> Back
          </button>
          <h1>Settings</h1>
        </div>

        {/* Profile section */}
        <div className="settings-section glass-card">
          <h3><User size={18} /> Profile</h3>

          {fields.map(([field,label])=><div className="settings-field" key={field}>
            <label htmlFor={'edit-'+field}>{label}</label>
            {editing!==field ? <div className="settings-row">
              {field==='avatarColor' ? <span className="settings-swatch" style={{background:values[field]}} aria-label="Current avatar color" role="img"/> :
               field==='avatar' && values.avatar ? <img className="settings-photo" src={values.avatar} alt="Current profile"/> :
               field==='birthDate' && values.birthDate ? new Date(values.birthDate+'T12:00:00').toLocaleDateString(undefined,{dateStyle:'long'}) :
               field==='showMatureContent' ? (values[field]?'On':'Off') : values[field] || 'Not set'}
              <button className="btn btn--ghost" aria-label={'Edit '+label} disabled={!!editing} onClick={()=>begin(field)}><Pencil size={16}/></button>
            </div> : <form onSubmit={e=>save(e,label)}>
              <fieldset disabled={busy} className="settings-editor">
              {field==='avatarColor' ? <div className="settings-color-grid">{AVATAR_COLORS.map((color,i)=><button key={color} type="button" aria-label={'Color '+(i+1)} aria-pressed={draft===color} className={'settings-color-btn '+(draft===color?'active':'')} style={{background:color}} onClick={()=>setDraft(color)}/>)}</div> :
               field==='avatar' ? <>
                {draft && <img className="settings-photo" src={draft} alt="Preview"/>}
                <input id="edit-avatar" aria-label="Upload profile picture" type="file" accept="image/*" onChange={async e=>{
                  const file=e.target.files?.[0]; if (!file) return;
                  setBusy(true); try {setDraft(await compressImageFile(file));setError('');}
                  catch {setError('Could not read this image.');} finally {setBusy(false);}
                }}/>
                <input className="settings-input" type="url" aria-label="Picture URL" placeholder="https://?" value={draft.startsWith('data:')?'':draft} onChange={e=>setDraft(e.target.value)}/>
                {draft && <button type="button" className="btn btn--ghost" onClick={()=>setDraft('')}>Remove picture</button>}
               </> : field==='showMatureContent' ? <input id={'edit-'+field} type="checkbox" checked={draft} onChange={e=>setDraft(e.target.checked)}/> :
               <input autoFocus required className="settings-input" id={'edit-'+field} type={field==='birthDate'?'date':'text'} max={field==='birthDate'?new Date().toLocaleDateString('en-CA'):undefined} maxLength={field==='displayName'?40:20} value={draft} onChange={e=>setDraft(e.target.value)}/>}
              {error && <p role="alert" className="settings-error">{error}</p>}
              <div className="settings-row"><button className="btn btn--primary" type="submit">{busy?'Saving?':'Save'}</button>
              <button className="btn btn--ghost" type="button" onClick={()=>setEditing('')}>Cancel</button></div>
              </fieldset>
            </form>}
          </div>)}
          <p className="settings-saved" role="status">{notice}</p>
        </div>

        {/* Linked accounts placeholder */}
        <div className="settings-section glass-card">
          <h3><Link2 size={18} /> Linked Accounts</h3>
          <p className="settings-placeholder-text">
            Connect your gaming accounts to import achievements and game library.
          </p>
          <div className="settings-accounts">
            <div className="settings-account">
              <span className="settings-account-name">🎮 Steam</span>
              <button className="btn btn--secondary" disabled>Coming Soon</button>
            </div>
            <div className="settings-account">
              <span className="settings-account-name">🎮 Epic Games</span>
              <button className="btn btn--secondary" disabled>Coming Soon</button>
            </div>
            <div className="settings-account">
              <span className="settings-account-name">🎮 PlayStation</span>
              <button className="btn btn--secondary" disabled>Coming Soon</button>
            </div>
            <div className="settings-account">
              <span className="settings-account-name">🎮 Xbox</span>
              <button className="btn btn--secondary" disabled>Coming Soon</button>
            </div>
          </div>
        </div>

        {/* Danger zone / Log Out */}
        <div className="settings-section settings-section--danger glass-card">
          <h3><LogOut size={18} /> Account Options</h3>
          <p className="settings-placeholder-text">
            Log out of your account. Your data is safely stored in the cloud.
          </p>
          <button className="btn settings-danger-btn" onClick={handleClearData}>
            <LogOut size={16} /> Log Out
          </button>
        </div>
      </div>
    </div>
  );
}
