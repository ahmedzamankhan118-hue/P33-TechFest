import React,{useEffect,useState,useContext,createContext,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Routes,Route,NavLink,Link,Navigate,useNavigate,useParams,useLocation} from 'react-router-dom';
import './style.css';
import {RegistrationPanel,Teams,EntryHistory,NoticeCenter,OrganizerEntries,Allowance,EntrySummary} from './registration-ui.jsx';
const Auth=createContext();
const ROLE_HOME={admin:'/admin',organizer:'/organizer',participant:'/participant',judge:'/judge'};
const STATE_LIST=['Upcoming','Open','Closed','Draft'];
const formats=['Workshop','Competition'];
const money=v=>'PKR '+Number(v).toLocaleString('en-PK');
const date=v=>v?new Date(v.slice(0,10)+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'';
const time=v=>v?date(v)+' · '+v.slice(11,16)+' PKT':'—';
async function api(path,method='GET',body){
  const res=await fetch('/api'+path,{method,credentials:'same-origin',headers:body!==undefined?{'Content-Type':'application/json'}:{},body:body===undefined?undefined:JSON.stringify(body)});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Request failed.');
  if(method!=='GET')window.dispatchEvent(new Event('p33-data-change'));
  return data;
}
function useData(path){
  const [data,setData]=useState(null),[error,setError]=useState(''),[rev,setRev]=useState(0);
  const reload=useCallback(()=>setRev(x=>x+1),[]);
  useEffect(()=>{let alive=true;setError('');api(path).then(v=>{if(alive)setData(v)}).catch(e=>{if(alive){setError(e.message);setData(null)}});return()=>{alive=false}},[path,rev]);
  return {data,error,reload};
}
function Status({error,success}){return <>{error&&<div className="notice error" role="alert">{error}</div>}{success&&<div className="notice success" role="status">{success}</div>}</>}
function Loader({error}){return error?<Status error={error}/>:<div className="empty">Loading festival information…</div>}
function Pill({state}){return <span className={'pill '+state.toLowerCase()}><span className="dot"/>{state}</span>}
function Clock({festival}){return <div className="clock"><span>Festival clock</span><strong>{time(festival.clock)}</strong></div>}
function Heading({title,description,children}){return <div className="heading"><div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{children}</div>}
function Field({label,children}){const id=React.useId();return <div className="field"><label htmlFor={id}>{label}</label>{React.cloneElement(children,{id})}</div>}
function useAction(){
  const [error,setError]=useState(''),[success,setSuccess]=useState(''),[busy,setBusy]=useState(false);
  async function run(fn,message){setError('');setSuccess('');setBusy(true);try{await fn();if(message)setSuccess(message);return true}catch(e){setError(e.message);return false}finally{setBusy(false)}}
  return {error,success,busy,run};
}
function App(){
  const [user,setUser]=useState(null),[ready,setReady]=useState(false),[authError,setAuthError]=useState('');
  useEffect(()=>{api('/me').then(d=>setUser(d.user)).catch(e=>setAuthError(e.message)).finally(()=>setReady(true))},[]);
  return <Auth.Provider value={{user,setUser,ready}}><Shell>{authError&&<Status error={authError}/>}<Routes>
    <Route path="/" element={<Home/>}/><Route path="/events" element={<Events/>}/><Route path="/events/:code" element={<EventDetails/>}/>
    <Route path="/sign-in" element={<AuthForm/>}/><Route path="/register" element={<AuthForm register/>}/>
    <Route path="/participant" element={<Guard role="participant"><Participant/></Guard>}/><Route path="/profile" element={<Guard role="participant"><Profile/></Guard>}/>
    <Route path="/teams" element={<Guard role="participant"><Teams ui={registrationUI}/></Guard>}/>
    <Route path="/entries" element={<Guard role="participant"><EntryHistory ui={registrationUI}/></Guard>}/>
    <Route path="/notices" element={<Guard role="participant"><NoticeCenter ui={registrationUI}/></Guard>}/>
    <Route path="/organizer/entries/:code" element={<Guard role="organizer"><OrganizerEntries ui={registrationUI}/></Guard>}/>
    <Route path="/organizer" element={<Guard role="organizer"><Organizer/></Guard>}/><Route path="/manage-events" element={<Guard role="organizer"><ManageEvents/></Guard>}/>
    <Route path="/admin" element={<Guard role="admin"><Admin/></Guard>}/><Route path="/users" element={<Guard role="admin"><Users/></Guard>}/>
    <Route path="/judge" element={<Guard role="judge"><Judge/></Guard>}/><Route path="*" element={<div className="empty"><h1>Page not found</h1><Link to="/">Go to Home</Link></div>}/>
  </Routes></Shell></Auth.Provider>
}
function Shell({children}){
  const {user,setUser,ready}=useContext(Auth),navigate=useNavigate(),location=useLocation(),[mobile,setMobile]=useState(false),action=useAction();
  useEffect(()=>setMobile(false),[location.pathname]);
  const links=[['/','Home'],['/events','Events']];
  const [unread,setUnread]=useState(0);
  useEffect(()=>{let active=true;const load=()=>{if(user?.role==='participant')api('/registration').then(d=>{if(active)setUnread(d.unread)}).catch(()=>{});else setUnread(0)};load();window.addEventListener('p33-data-change',load);return()=>{active=false;window.removeEventListener('p33-data-change',load)}},[user?.id,location.pathname]);
  if(user?.role==='participant')links.push(['/participant','Participant Dashboard'],['/profile','My Profile'],['/teams','My Teams'],['/entries','My Entries'],['/notices','Notices'+(unread?' ('+unread+')':'')]);
  if(user?.role==='organizer')links.push(['/organizer','Organizer Dashboard'],['/manage-events','Manage Events']);
  if(user?.role==='admin')links.push(['/admin','Admin Dashboard'],['/users','Users']);
  if(user?.role==='judge')links.push(['/judge','My Account']);
  async function signout(){await action.run(async()=>{await api('/sign-out','POST',{});window.location.assign('/')});}
  return <><header className="topbar"><div className="nav-wrap"><Link to="/" className="brand"><span className="brand-icon">TF<span>↗</span></span><span>TECHFEST<small>UNIVERSITY · P33</small></span></Link><button className="menu-toggle secondary" onClick={()=>setMobile(!mobile)} aria-expanded={mobile} aria-label="Toggle menu">☰</button><nav className={mobile?'nav open':'nav'} aria-label="Main navigation">{links.map(([p,t])=><NavLink key={p} to={p} end={p==='/'}>{t}</NavLink>)}<div className="nav-actions">{ready&&(user?<><span className="identity">{user.name}<small>{user.role}</small></span><button className="secondary" onClick={signout} disabled={action.busy}>Sign Out</button></>:<><Link to="/sign-in" className="button secondary">Sign In</Link><Link to="/register" className="button">Register</Link></>)}</div></nav></div></header><main className="container"><Status error={action.error}/>{children}</main><footer><div className="footer-inner"><span>University Technology Festival · P33</span><span>Pakistan Standard Time (UTC+5)</span></div></footer></>
}
function Guard({role,children}){
 const {user,ready}=useContext(Auth);
 if(!ready)return <Loader/>;
 if(!user)return <Navigate to="/sign-in" replace/>;
 if(user.role!==role)return <div className="empty"><h1>Access denied</h1><p>Your account does not have permission to view this page.</p><Link className="button" to={ROLE_HOME[user.role]}>Go to your dashboard</Link></div>;
 return children;
}
function Home(){
  const {data,error}=useData('/home');if(!data)return <Loader error={error}/>;
  const {festival:f,publishedCount,deadlines}=data;
  return <><Heading title="Home"/><section className="hero"><div className="hero-copy"><div className="eyebrow">UNIVERSITY TECHNOLOGY FESTIVAL · {f.profileId}</div><h2>{f.title}</h2><p className="hero-date">{date(f.firstDate)} — {date(f.lastDate)}</p><p>Discover workshops and competitions across three days of technology, creativity and collaboration.</p><div className="actions"><Link to="/events" className="button accent">Browse Events <span>→</span></Link><Link to="/register" className="button hero-outline">Register</Link><Link to="/sign-in" className="button hero-outline">Sign In</Link></div></div><div className="hero-art" aria-hidden="true"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="orbit orbit-c"/><div className="art-square">{"{ }"}</div><span className="spark s1">✦</span><span className="spark s2">✧</span><span className="spark s3">+</span></div></section>
  <div className="home-stats"><div className="stat"><span>Festival dates</span><strong>{date(f.firstDate)} – {date(f.lastDate)}</strong></div><div className="stat"><span>Profile ID</span><strong>{f.profileId}</strong></div><div className="stat"><span>Total published events</span><strong>{publishedCount}</strong></div><Clock festival={f}/></div>
  <section><div className="section-heading"><h2>Next registration deadlines</h2><Link to="/events">View all events →</Link></div>{deadlines.length?<div className="event-grid">{deadlines.map(e=><EventCard key={e.code} e={e}/>)}</div>:<div className="empty">No future registration deadlines.</div>}</section></>
}
function EventCard({e}){
 return <article className="event-card"><div className="card-top"><span className="event-code">{e.code}</span><Pill state={e.state}/></div><div className={'format-symbol '+e.format.toLowerCase()}>{e.format==='Workshop'?'⌘':'↗'}</div><span className="format">{e.format}</span><h3><Link to={'/events/'+e.code}>{e.title}</Link></h3><div className="event-meta"><div><small>Entry fee</small><strong>{money(e.fee)}</strong></div><div><small>Closing time</small><strong>{time(e.closing)}</strong></div></div>{Number.isInteger(e.vacancies)&&<EntrySummary e={e}/>}<Link className="card-link" to={'/events/'+e.code}>Event Details <span>→</span></Link></article>
}
const blankFilters={search:'',format:'',state:'',sort:'default'};
function Events(){
 const [filters,setFilters]=useState(blankFilters),[page,setPage]=useState(1);
 const query=new URLSearchParams({...filters,page:String(page)}).toString();
 const {data,error}=useData('/events?'+query);
 function update(key,value){setFilters(f=>({...f,[key]:value}));setPage(1)}
 return <><Heading title="Events" description="Explore the published festival program." >{data&&<Clock festival={data.festival}/>}</Heading><div className="panel filter-panel"><div className="filter-grid"><Field label="Title search"><input value={filters.search} onChange={e=>update('search',e.target.value)} placeholder="Search by title…"/></Field><Field label="Format"><select value={filters.format} onChange={e=>update('format',e.target.value)}><option value="">All formats</option>{formats.map(x=><option key={x}>{x}</option>)}</select></Field><Field label="State"><select value={filters.state} onChange={e=>update('state',e.target.value)}><option value="">All states</option>{STATE_LIST.slice(0,3).map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Sort"><select value={filters.sort} onChange={e=>update('sort',e.target.value)}><option value="default">Default catalog order</option><option value="feeAsc">Fee: low to high</option><option value="feeDesc">Fee: high to low</option><option value="closeAsc">Closing time: earliest</option><option value="closeDesc">Closing time: latest</option></select></Field></div><button className="secondary" onClick={()=>{setFilters({...blankFilters});setPage(1)}}>Clear Filters</button></div>
 {data?<><div className="results-bar"><strong>{data.total} matching {data.total===1?'event':'events'}</strong><span>Page {data.page} of {data.pages}</span></div>{data.items.length?<div className="event-grid">{data.items.map(e=><EventCard e={e} key={e.code}/>)}</div>:<div className="empty"><h3>No matching events</h3><p>Try changing or clearing the filters.</p></div>}<div className="pagination"><button className="secondary" disabled={data.page<=1} onClick={()=>setPage(data.page-1)}>← Previous</button><span>{data.page} / {data.pages}</span><button className="secondary" disabled={data.page>=data.pages} onClick={()=>setPage(data.page+1)}>Next →</button></div></>:<Loader error={error}/>}</>
}
function EventDetails(){
 const {code}=useParams(),{data,error,reload}=useData('/events/'+encodeURIComponent(code)),{user}=useContext(Auth);
 if(!data||data.event.code!==code)return <><Link to="/events">← Back to Events</Link><Loader error={error}/></>;
 const {event:e,festival:f}=data;
 return <><Link to="/events" className="back">← Back to Events</Link><Heading title="Event Details"><Clock festival={f}/></Heading><article className="panel detail"><div className="card-top"><span className="event-code">{e.code}</span><Pill state={e.state}/></div><div className="format">{e.format}</div><h2>{e.title}</h2><p className="description">{e.description}</p><div className="details-grid">{[['Event code',e.code],['Format',e.format],['Capacity',e.capacity+' entries'],['Entry fee',money(e.fee)],['Opening time',time(e.opening)],['Closing time',time(e.closing)],['Organizer',e.organizerName],['Registration state',e.state]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div></article>{Number.isInteger(e.vacancies)&&<RegistrationPanel e={e} user={user} reload={reload} ui={registrationUI}/>}</>
}
function AuthForm({register=false}){
 const {user,setUser}=useContext(Auth),navigate=useNavigate(),a=useAction(),[form,setForm]=useState({name:'',email:'',password:'',university:'',division:'A'});
 useEffect(()=>setForm({name:'',email:'',password:'',university:'',division:'A'}),[register]);
 if(user)return <Navigate to={ROLE_HOME[user.role]} replace/>;
 const change=k=>e=>setForm({...form,[k]:e.target.value});
 async function submit(e){e.preventDefault();await a.run(async()=>{const payload=register?form:{email:form.email,password:form.password};const d=await api(register?'/register':'/sign-in','POST',payload);setUser(d.user);navigate(ROLE_HOME[d.user.role]);});}
 return <div className="auth-layout"><div className="auth-aside"><div className="eyebrow">TECHFEST · P33</div><h2>{register?'Join the festival.':'Welcome back.'}</h2><p>{register?'Create a participant account to explore open events and manage your profile.':'Sign in with your assigned festival account.'}</p><div className="aside-decoration">✳</div></div><section className="panel auth-panel"><h1>{register?'Register':'Sign In'}</h1><p>{register?'Create your participant account.':'Enter your email and password.'}</p><Status {...a}/><form onSubmit={submit} className="form-stack">
 {register&&<Field label="Name"><input required value={form.name} onChange={change('name')} autoComplete="name"/></Field>}
 <Field label="Email"><input type="email" required value={form.email} onChange={change('email')} autoComplete="email"/></Field><Field label="Password"><input type="password" required minLength={register?8:undefined} value={form.password} onChange={change('password')} autoComplete={register?'new-password':'current-password'}/></Field>
 {register&&<><Field label="University"><input required value={form.university} onChange={change('university')}/></Field><Field label="Academic division"><select value={form.division} onChange={change('division')}><option>A</option><option>B</option><option>C</option></select></Field></>}
 <button disabled={a.busy}>{a.busy?'Please wait…':register?'Register':'Sign In'}</button></form><p className="auth-switch">{register?'Already registered?':'New participant?'} <Link to={register?'/sign-in':'/register'}>{register?'Sign In':'Register'}</Link></p></section></div>
}
function Stats({counts}){return <div className="stats-grid">{Object.entries(counts).map(([k,v])=><div className="stat" key={k}><span>{k.charAt(0).toUpperCase()+k.slice(1)}</span><strong>{v}</strong></div>)}</div>}
function Participant(){
 const {data,error}=useData('/participant');if(!data)return <Loader error={error}/>;
 return <><Heading title="Participant Dashboard" description={'Welcome, '+data.user.name+'.'}><Clock festival={data.festival}/></Heading><section className="panel profile-summary"><div><h2>Personal details</h2><p>{data.user.email} · {data.user.university} · Division {data.user.division}</p></div><Link to="/profile" className="button secondary">My Profile</Link></section>{data.registration&&<><Allowance registration={data.registration}/><div className="actions task2-links"><Link to="/teams" className="button secondary">My Teams</Link><Link to="/entries" className="button secondary">My Entries</Link><Link to="/notices" className="button secondary">Notices ({data.registration.unread} unread)</Link></div></>}<h2>Open events</h2>{data.events.length?<div className="event-grid">{data.events.map(e=><EventCard key={e.code} e={e}/>)}</div>:<div className="empty">No events are currently open for registration.</div>}</>
}
function Profile(){
 const {data,error}=useData('/profile');
 return <><Heading title="My Profile" description="Only your name and university can be changed." />{data?<ProfileEditor user={data.user}/>:<Loader error={error}/>}</>
}
function ProfileEditor({user}){
 const [name,setName]=useState(user.name),[university,setUniversity]=useState(user.university),{setUser}=useContext(Auth),a=useAction();
 return <div className="panel narrow"><Status {...a}/><form className="form-stack" onSubmit={e=>{e.preventDefault();a.run(async()=>{const d=await api('/profile','PATCH',{name,university});setUser(d.user)},'Profile saved.')}}><Field label="Name"><input value={name} onChange={e=>setName(e.target.value)} required/></Field><Field label="Email"><input disabled value={user.email}/></Field><Field label="University"><input required value={university} onChange={e=>setUniversity(e.target.value)}/></Field><Field label="Academic division"><input value={user.division} disabled/></Field><Field label="Role"><input value={user.role} disabled/></Field><button disabled={a.busy}>Save</button></form></div>
}
function Organizer(){
 const {data,error}=useData('/organizer');if(!data)return <Loader error={error}/>;
 return <><Heading title="Organizer Dashboard" description="Overview of your owned festival events."><Clock festival={data.festival}/></Heading><Stats counts={data.counts}/><div className="panel profile-summary"><div><h2>Manage your program</h2><p>Create drafts, edit event details and publish valid registrations.</p></div><Link className="button" to="/manage-events">Manage Events</Link></div><h2>Your events</h2><EventTable events={data.events} actions={e=><Link className="button secondary small" to={'/organizer/entries/'+e.code}>Inspect entries</Link>}/></>
}
function EventTable({events,admin=false,actions}){
 return events.length?<div className="table-wrap"><table><thead><tr><th>Event code</th><th>Title</th><th>Format</th><th>Entry fee</th><th>Closing time</th><th>State</th>{admin&&<th>Organizer</th>}{actions&&<th>Actions</th>}</tr></thead><tbody>{events.map(e=><tr key={e.code}><td><Link to={'/events/'+e.code}>{e.code}</Link></td><td>{e.title}</td><td>{e.format}</td><td>{money(e.fee)}</td><td>{time(e.closing)}</td><td><Pill state={e.state}/></td>{admin&&<td>{e.organizerName}</td>}{actions&&<td>{actions(e)}</td>}</tr>)}</tbody></table></div>:<div className="empty">No matching events.</div>
}
const blankEvent={code:'',title:'',description:'',format:'Workshop',capacity:'1',fee:'0',opening:'',closing:''};
function ManageEvents(){
 const [search,setSearch]=useState(''),[editing,setEditing]=useState(null);
 const {data,error,reload}=useData('/organizer?search='+encodeURIComponent(search)),a=useAction();
 function publish(e){a.run(async()=>{await api('/organizer/events/'+e.code+'/'+(e.published?'unpublish':'publish'),'POST',{});reload();setEditing(null);},e.published?'Event unpublished.':'Event published.')}
 return <><Heading title="Manage Events" description="Create and manage your owned events.">{data&&<Clock festival={data.festival}/>}</Heading><div className="panel toolbar"><Field label="Search owned events"><input placeholder="Title or event code" value={search} onChange={e=>setSearch(e.target.value)}/></Field><button onClick={()=>setEditing({...blankEvent,new:true})}>Create Event</button></div><Status {...a}/>
 {editing&&data&&<EventEditor key={editing.code+(editing.new?'new':'edit')} event={editing} festival={data.festival} cancel={()=>setEditing(null)} saved={()=>{setEditing(null);reload();}}/>}
 {data?<EventTable events={data.events} actions={e=><div className="row-actions"><Link className="button secondary small" to={'/organizer/entries/'+e.code}>Inspect entries</Link><button className="secondary small" onClick={()=>setEditing(e)}>Edit</button><button className="small" disabled={a.busy} onClick={()=>publish(e)}>{e.published?'Unpublish':'Publish'}</button></div>}/>:<Loader error={error}/>}<p className="muted">Published events can be published or unpublished only before opening. After opening, only title and description may be changed.</p></>
}
function EventEditor({event,festival,cancel,saved}){
 const [form,setForm]=useState({...event}),a=useAction(),locked=!event.new&&event.published&&festival.clock>=event.opening;
 const on=k=>e=>setForm({...form,[k]:e.target.value});
 async function submit(e){e.preventDefault();await a.run(async()=>{const {code,title,description,format,capacity,fee,opening,closing}=form;const body={code,title,description,format,capacity:Number(capacity),fee:Number(fee),opening,closing};await api('/organizer/events'+(event.new?'':'/'+event.code),event.new?'POST':'PATCH',body);saved();});}
 return <div className="panel editor"><div className="section-heading"><h2>{event.new?'Create Event':'Edit '+event.code}</h2><button className="secondary small" onClick={cancel}>Cancel</button></div><Status {...a}/>{locked&&<p className="muted">This event has opened. Only Title and Description are editable.</p>}<form onSubmit={submit} className="form-stack"><div className="form-grid"><Field label="Event code"><input required value={form.code} onChange={on('code')} disabled={!event.new} pattern="[A-Z0-9]+" placeholder="W105"/></Field><Field label="Title"><input required value={form.title} onChange={on('title')}/></Field></div><Field label="Description"><textarea required rows="3" value={form.description} onChange={on('description')}/></Field><div className="form-grid three"><Field label="Format"><select disabled={locked} value={form.format} onChange={on('format')}>{formats.map(f=><option key={f}>{f}</option>)}</select></Field><Field label="Capacity"><input disabled={locked} required type="number" min="1" max="24" step="1" value={form.capacity} onChange={on('capacity')}/></Field><Field label="Entry fee (PKR)"><input disabled={locked} required type="number" min="0" max="6500" step="1" value={form.fee} onChange={on('fee')}/></Field></div><div className="form-grid"><Field label="Opening time (PKT)"><input disabled={locked} required type="datetime-local" step="60" value={form.opening} onChange={on('opening')}/></Field><Field label="Closing time (PKT)"><input disabled={locked} required type="datetime-local" step="60" value={form.closing} onChange={on('closing')}/></Field></div><div className="actions"><button disabled={a.busy}>{event.new?'Create Event':'Save'}</button><button type="button" className="secondary" onClick={cancel}>Cancel</button></div></form></div>
}
function Admin(){
 const {data,error,reload}=useData('/admin');if(!data)return <Loader error={error}/>;
 return <><Heading title="Admin Dashboard" description="Manage the festival configuration and stored clock."><Clock festival={data.festival}/></Heading><h2>Festival-wide event totals</h2><Stats counts={data.counts}/><h2>Account totals</h2><Stats counts={data.accountCounts}/><AdminSettings key={data.festival.title+data.festival.firstDate+data.festival.clock} festival={data.festival} reload={reload}/><div className="section-heading"><h2>All festival events</h2><Link to="/users" className="button secondary">Users</Link></div><EventTable events={data.events} admin/></>
}
function AdminSettings({festival,reload}){
 const [title,setTitle]=useState(festival.title),[firstDate,setFirstDate]=useState(festival.firstDate),[clock,setClock]=useState(festival.clock),a=useAction(),b=useAction();
 return <div className="two-panels"><section className="panel"><h2>Festival settings</h2><Status {...a}/><form className="form-stack" onSubmit={e=>{e.preventDefault();a.run(async()=>{await api('/admin/settings','PATCH',{title,firstDate});reload()},'Festival settings saved.')}}><Field label="Festival title"><input value={title} onChange={e=>setTitle(e.target.value)} required/></Field><Field label="First date"><input type="date" disabled={festival.datesLocked} value={firstDate} onChange={e=>setFirstDate(e.target.value)} required/></Field><Field label="Last date (calculated)"><input value={festival.lastDate} disabled/></Field>{festival.datesLocked&&<p className="muted">Festival dates are permanently locked after first publication.</p>}<button disabled={a.busy}>Save</button></form></section><section className="panel"><h2>Festival clock</h2><Status {...b}/><form className="form-stack" onSubmit={e=>{e.preventDefault();b.run(async()=>{await api('/admin/clock','POST',{clock});reload()},'Clock advanced.')}}><Clock festival={festival}/><Field label="New festival clock (PKT)"><input required value={clock} type="datetime-local" step="60" onChange={e=>setClock(e.target.value)}/></Field><p className="muted">Clock only moves forward. A single advance recalculates every event state.</p><button disabled={b.busy}>Advance Clock</button></form></section></div>
}
function Users(){
 const [search,setSearch]=useState(''),[role,setRole]=useState(''),[form,setForm]=useState({name:'',email:'',password:'',role:'organizer'}),[creating,setCreating]=useState(false),a=useAction();
 const {data,error,reload}=useData('/admin/users?'+new URLSearchParams({search,role}));
 return <><Heading title="Users" description="Create organizer and judge accounts and view existing users."><button onClick={()=>setCreating(!creating)}>Create User</button></Heading><Status {...a}/>{creating&&<div className="panel editor"><h2>Create User</h2><form className="form-stack" onSubmit={e=>{e.preventDefault();a.run(async()=>{await api('/admin/users','POST',form);setForm({name:'',email:'',password:'',role:'organizer'});setCreating(false);reload()},'User created.')}}><div className="form-grid"><Field label="Name"><input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></Field><Field label="Email"><input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></Field><Field label="Password"><input type="password" minLength="8" required value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></Field><Field label="Role"><select value={form.role} onChange={e=>setForm({...form,role:e.target.value})}><option value="organizer">Organizer</option><option value="judge">Judge</option></select></Field></div><div className="actions"><button disabled={a.busy}>Create User</button><button type="button" className="secondary" onClick={()=>setCreating(false)}>Cancel</button></div></form></div>}<div className="panel filter-panel"><div className="form-grid"><Field label="Search by name or email"><input value={search} onChange={e=>setSearch(e.target.value)}/></Field><Field label="Role"><select value={role} onChange={e=>setRole(e.target.value)}><option value="">All roles</option>{['admin','organizer','judge','participant'].map(x=><option key={x} value={x}>{x}</option>)}</select></Field></div></div>{data?(data.users.length?<div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>University</th><th>Academic division</th></tr></thead><tbody>{data.users.map(u=><tr key={u.id}><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.university||'—'}</td><td>{u.division||'—'}</td></tr>)}</tbody></table></div>:<div className="empty">No matching users.</div>):<Loader error={error}/>}</>
}
function Judge(){const {user}=useContext(Auth);return <><Heading title="My Account"/><div className="panel narrow details-grid">{[['Name',user.name],['Email',user.email],['Role','Judge']].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div></>}
const registrationUI={api,useData,useAction,Status,Loader,Heading,Field,Clock,time,Auth};
createRoot(document.getElementById('root')).render(<BrowserRouter><App/></BrowserRouter>);
