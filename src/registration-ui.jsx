import React,{useContext,useState} from 'react';
import {Link,useLocation,useParams} from 'react-router-dom';
const active=s=>['Confirmed','Waiting'].includes(s);
const label=s=><span className={'entry-state '+String(s).toLowerCase().replaceAll(' ','-')}>{s}</span>;
const roster=members=><ul className="roster">{members.map(m=><li key={m.id}><strong>{m.name}</strong><small>{m.email} · Division {m.division}</small></li>)}</ul>;
const post=(ui,action,body)=>ui.api('/registration/'+action,'POST',body);
export function EntrySummary({e}){
 return <div className="entry-metrics"><span><strong>{e.vacancies}</strong> vacant</span><span><strong>{e.queueSize}</strong> waiting</span>{e.myStatus&&label(e.myStatus)}</div>
}
export function Allowance({registration:r}){
 return <div className="stats-grid allowance"><div className="stat"><span>Confirmed entries</span><strong>{r.confirmed} / 5</strong></div><div className="stat"><span>Remaining allowance</span><strong>{r.remaining}</strong></div><div className="stat"><span>Waiting entries</span><strong>{r.history.filter(e=>e.status==='Waiting').length}</strong></div><div className="stat"><span>Unread notices</span><strong>{r.unread}</strong></div></div>
}
export function RegistrationPanel({e,user,reload,ui}){
 const a=ui.useAction(),{Status}=ui,participant=user?.role==='participant',canWithdraw=e.myEntry&&(e.myEntry.teamId?e.myEntry.captainId===user?.id:true);
 function act(action,body){a.run(async()=>{await post(ui,action,body);reload()},action==='withdraw'?'Entry withdrawn.':'Request processed. Check your status and notices.')}
 return <section className="panel registration-panel"><h2>Event registration</h2><div className="entry-metrics wide"><span><strong>{e.occupancy}</strong> confirmed</span><span><strong>{e.vacancies}</strong> vacancies</span><span><strong>{e.queueSize}</strong> waiting</span></div>
 {participant&&<><p>Your status: {label(e.myStatus||'Not entered')}</p><Status {...a}/>{e.myEntry&&<p className="muted">Entry ID: {e.myEntry.id}{e.myEntry.teamName?' · '+e.myEntry.teamName:''}</p>}{e.state==='Open'&&(e.myEntry?(canWithdraw&&<button disabled={a.busy} className="secondary" onClick={()=>act('withdraw',{entryId:e.myEntry.id})}>Withdraw Entry</button>):e.format==='Workshop'?<button disabled={a.busy} onClick={()=>act('enter',{eventCode:e.code})}>{e.vacancies?'Request Place':'Join Waiting List'}</button>:<Link className="button" to={'/teams?event='+encodeURIComponent(e.code)}>{e.myTeam?'Manage Team':'Form or Join Team'}</Link>)}{e.state!=='Open'&&<p className="muted">Registration is not open.</p>}</>}
 {!user&&e.state==='Open'&&<Link to="/sign-in" className="button">Sign In to register</Link>}
 </section>
}
export function Teams({ui}){
 const {data,error,reload}=ui.useData('/registration'),a=ui.useAction(),{user}=useContext(ui.Auth),location=useLocation();
 const [code,setCode]=useState(new URLSearchParams(location.search).get('event')||''),[name,setName]=useState('');
 const {Heading,Clock,Loader,Status,Field}=ui;
 if(!data)return <Loader error={error}/>;
 const competitions=data.events.filter(e=>e.format==='Competition'&&e.state==='Open');
 const eligible=competitions.filter(e=>!data.teams.some(t=>t.eventCode===e.code));
 const selected=eligible.some(e=>e.code===code)?code:eligible[0]?.code||'';
 const eventFor=code=>data.events.find(e=>e.code===code);
 function act(action,body,message){return a.run(async()=>{await post(ui,action,body);reload()},message||'Team updated.')}
 return <><Heading title="My Teams" description="Form competition teams, manage members and submit your roster."><Clock festival={data.festival}/></Heading><Status {...a}/>
 <section className="panel"><h2>Form a team</h2>{eligible.length?<form className="form-stack" onSubmit={async e=>{e.preventDefault();if(await act('form',{eventCode:selected,name},'Team created.'))setName('')}}><div className="form-grid"><Field label="Competition"><select value={selected} onChange={e=>setCode(e.target.value)}>{eligible.map(e=><option key={e.code} value={e.code}>{e.code} — {e.title}</option>)}</select></Field><Field label="Team name"><input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></Field></div><button disabled={a.busy}>Form Team</button></form>:<p className="muted">No open competitions available for a new team.</p>}</section>
 <h2>Accepted teams</h2>{data.teams.length?<div className="team-grid">{data.teams.map(t=><TeamCard key={t.id} team={t} event={eventFor(t.eventCode)} user={user} act={act} busy={a.busy} ui={ui}/>)}</div>:<div className="empty">You have not joined any teams.</div>}
 <h2>Invitations</h2>{data.invitations.length?<div className="table-wrap"><table><thead><tr><th>Direction</th><th>Competition / team</th><th>Sender</th><th>Recipient</th><th>Sent</th><th>Outcome</th><th>Action</th></tr></thead><tbody>{data.invitations.map(i=><tr key={i.id}><td>{i.direction}</td><td>{i.eventCode}<br/>{i.teamName}</td><td>{i.sender.name}<br/><small>{i.sender.email}</small></td><td>{i.recipient.name}<br/><small>{i.recipient.email}</small></td><td>{ui.time(i.time)}</td><td>{label(i.status)}{i.outcomeTime&&<small className="block">{ui.time(i.outcomeTime)}</small>}</td><td>{i.status==='Pending'&&i.direction==='Received'&&<div className="row-actions"><button disabled={a.busy} className="small" onClick={()=>act('accept',{invitationId:i.id},'Invitation accepted.')}>Accept</button><button className="secondary small" disabled={a.busy} onClick={()=>act('decline',{invitationId:i.id},'Invitation declined.')}>Decline</button></div>}</td></tr>)}</tbody></table></div>:<div className="empty">No invitations received or sent.</div>}</>
}
function TeamCard({team:t,event,user,act,busy,ui}){
 const [email,setEmail]=useState(''),[leader,setLeader]=useState(''),{Field}=ui;
 const captain=t.captainId===user.id,open=event?.state==='Open',canEdit=open&&!t.locked,others=t.roster.filter(m=>m.id!==user.id);
 return <article className="panel team-card"><div className="section-heading"><div><span className="event-code">{t.eventCode}</span><h3>{t.name}</h3></div>{label(t.registrationStatus)}</div><p><Link to={'/events/'+t.eventCode}>{event?.title||t.eventCode}</Link> · {t.id}</p><p><strong>Captain:</strong> {t.captain?.name} {captain&&'(you)'}</p><h4>Accepted roster ({t.roster.length}/4)</h4>{roster(t.roster)}
 <h4>Outstanding invitations ({t.invitations.length})</h4>{t.invitations.length?<ul className="roster">{t.invitations.map(i=><li key={i.id}><span>{i.recipient.email}</span>{captain&&canEdit&&<button className="secondary small" disabled={busy} onClick={()=>act('revoke',{invitationId:i.id},'Invitation revoked.')}>Revoke</button>}</li>)}</ul>:<p className="muted">None.</p>}
 {t.locked&&<p className="muted">Roster and captaincy are locked by an active entry.</p>}{captain&&canEdit&&<><form className="form-stack" onSubmit={async e=>{e.preventDefault();if(await act('invite',{teamId:t.id,email},'Invitation sent.'))setEmail('')}}><Field label="Invite participant by email"><input type="email" value={email} required onChange={e=>setEmail(e.target.value)}/></Field><button disabled={busy||t.roster.length===4}>Invite</button></form>{others.length>0&&<form className="form-stack transfer-form" onSubmit={e=>{e.preventDefault();act('transfer',{teamId:t.id,memberId:leader||others[0].id},'Captaincy transferred.')}}><Field label="Transfer leadership"><select value={leader||others[0].id} onChange={e=>setLeader(e.target.value)}>{others.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></Field><button disabled={busy} className="secondary">Transfer Captaincy</button></form>}
 <button className="entry-action" disabled={busy||t.roster.length<2} onClick={()=>act('enter',{teamId:t.id,eventCode:t.eventCode},'Entry request processed.')}>{event?.vacancies===0?'Join Waiting List':'Enter Team'}</button>{t.roster.length<2&&<small className="muted block">Accept at least two members, including the captain, to enter.</small>}</>}
 {!captain&&canEdit&&<button className="secondary" disabled={busy} onClick={()=>act('leave',{teamId:t.id},'Team left.')}>Leave Team</button>}
 {captain&&t.locked&&open&&event?.myEntry&&<button className="secondary" disabled={busy} onClick={()=>act('withdraw',{entryId:event.myEntry.id},'Entry withdrawn.')}>Withdraw Entry</button>}
 </article>
}
function EntryTable({entries,ui,actions,positions=false}){
 return entries.length?<div className="table-wrap"><table><thead><tr>{positions&&<th>Queue position</th>}<th>Entry / event</th><th>Roster at submission</th><th>Captain / division</th><th>Submitted</th><th>Confirmed at</th><th>Status</th>{positions&&<th>Blocking members</th>}{actions&&<th>Action</th>}</tr></thead><tbody>{entries.map(e=><tr key={e.id}>{positions&&<td>{e.position}</td>}<td><strong>{e.id}</strong><br/><Link to={'/events/'+e.eventCode}>{e.eventCode}</Link>{e.teamName&&<small className="block">{e.teamName}</small>}</td><td>{roster(e.roster)}</td><td>{e.captain?.name||'Individual'}<br/>Division {e.division}</td><td>{ui.time(e.submittedAt)}</td><td>{ui.time(e.confirmedAt)}</td><td>{label(e.status)}{e.withdrawalReason&&<small className="block">Reason: {e.withdrawalReason}</small>}</td>{positions&&<td>{e.blockingMembers.length?roster(e.blockingMembers):'Eligible'}</td>}{actions&&<td>{actions(e)}</td>}</tr>)}</tbody></table></div>:<div className="empty">No entries.</div>
}
export function EntryHistory({ui}){
 const {data,error,reload}=ui.useData('/registration'),{user}=useContext(ui.Auth),a=ui.useAction(),{Heading,Clock,Loader,Status}=ui;
 if(!data)return <Loader error={error}/>;
 return <><Heading title="My Entries" description="Review your individual and team confirmations, waiting claims and history."><Clock festival={data.festival}/></Heading><Allowance registration={data}/><Status {...a}/><EntryTable entries={data.history} ui={ui} actions={e=>active(e.status)&&data.events.find(x=>x.code===e.eventCode)?.state==='Open'&&(!e.teamId||e.captainId===user.id)?<button disabled={a.busy} className="secondary small" onClick={()=>a.run(async()=>{await post(ui,'withdraw',{entryId:e.id});reload()},'Entry withdrawn.')}>Withdraw Entry</button>:null}/></>
}
export function NoticeCenter({ui}){
 const {data,error,reload}=ui.useData('/registration'),a=ui.useAction(),{Heading,Clock,Loader,Status}=ui;
 if(!data)return <Loader error={error}/>;
 return <><Heading title="Notices" description={data.unread+' unread notices'}><Clock festival={data.festival}/></Heading><Status {...a}/>{data.notices.length?<div className="notice-list">{data.notices.map(n=><article className={'panel notice-item '+(n.read?'':'unread')} key={n.id}><div><div className="card-top"><strong>{n.action}</strong>{!n.read&&<span className="entry-state waiting">Unread</span>}</div><p><Link to={'/events/'+n.eventCode}>{n.eventCode}</Link>{n.teamName?' · '+n.teamName:''}{n.entryId?' · '+n.entryId:''}{n.invitationId?' · '+n.invitationId:''}</p>{n.reason&&<p>Reason: {n.reason}</p>}<small>{ui.time(n.time)}</small></div>{!n.read&&<button className="secondary small" disabled={a.busy} onClick={()=>a.run(async()=>{await post(ui,'read',{noticeId:n.id});reload()})}>Mark as read</button>}</article>)}</div>:<div className="empty">You have no notices.</div>}</>
}
export function OrganizerEntries({ui}){
 const {code}=useParams(),{data,error,reload}=ui.useData('/organizer/entries/'+encodeURIComponent(code)),a=ui.useAction(),[selected,setSelected]=useState(null),[reason,setReason]=useState('');
 const {Heading,Clock,Loader,Status,Field}=ui;
 if(!data)return <Loader error={error}/>;
 return <><Link to="/manage-events" className="back">← Manage Events</Link><Heading title={'Event Entries — '+code} description={data.event.title}><Clock festival={data.festival}/></Heading><div className="stats-grid">{[['Capacity',data.capacity],['Occupied',data.occupancy],['Vacancies',data.vacancies],['Queue size',data.queueSize]].map(([k,v])=><div className="stat" key={k}><span>{k}</span><strong>{v}</strong></div>)}</div><Status {...a}/>
 {selected&&<section className="panel"><h2>Withdraw {selected.id}</h2><form className="form-stack" onSubmit={e=>{e.preventDefault();a.run(async()=>{await post(ui,'withdraw',{entryId:selected.id,reason});setSelected(null);setReason('');reload()},'Entry withdrawn and eligible queues settled.')}}><Field label="Withdrawal reason"><textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></Field><div className="actions"><button disabled={a.busy}>Confirm Withdrawal</button><button type="button" className="secondary" onClick={()=>{setSelected(null);setReason('')}}>Cancel</button></div></form></section>}
 <h2>Ordered waiting claims</h2><p className="muted">Division B, A, C; then original request order. Blocked claims retain their place.</p><EntryTable entries={data.queue} ui={ui} positions/><h2>All entry records</h2><EntryTable entries={data.entries} ui={ui} actions={e=>active(e.status)&&data.event.state==='Open'?<button className="secondary small" onClick={()=>{setSelected(e);setReason('')}}>Withdraw Entry</button>:null}/></>
}
