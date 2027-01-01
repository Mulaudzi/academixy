import { CampusDrawing } from './CampusDrawing'
import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent, type FormEvent } from 'react'


const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
function depth(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || reduced()) return
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--x', String((e.clientX - box.left) * 2 / box.width - 1))
  e.currentTarget.style.setProperty('--y', String((e.clientY - box.top) * 2 / box.height - 1))
}

function resetDepth(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty('--x')
  e.currentTarget.style.removeProperty('--y')
}

function prepareEmail(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  const data = new FormData(e.currentTarget)
  const body = ['name','email','school','message'].map(field => data.get(field)).join('\n')
  window.location.href = 'mailto:hello@academixy.com?subject=Academixy%20enquiry&body=' + encodeURIComponent(body)
}

function VisitorChat() {
  const [history, setHistory] = useState<{question:string; answer:string}[]>([])
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  async function ask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const question = String(new FormData(form).get('question')).trim()
    if (!question || pending) return
    setPending(true)
    setError('')
    try {
      const {default:api}=await import('@/lib/api')
      const {data}=await api.post<{answer:string}>('/help/assistant/public',{
        question,history:history.slice(-5).map(t=>({...t,answer:t.answer.slice(0,1200)})),page:'/',chat_version:2
      })
      const reply=data?.answer
      if (typeof reply !== 'string' || !reply.trim()) throw Error()
      setHistory([...history.slice(-9),{question,answer:reply}])
      form.reset()
    } catch {setError('Lufuno could not answer. Please try again or call 079 928 2775.')}
    finally {setPending(false)}
  }
  return <form onSubmit={ask} className="visitor">
    <h3>Lufuno</h3><small>Lufuno is AI. Leave out private information.</small>
    <div aria-live="polite">{history.map((t,i)=><div key={i}><strong>{t.question}</strong><p>{t.answer}</p></div>)}{error}</div>
    <label>Ask about Academixy<input required minLength={2} name="question" maxLength={500} readOnly={pending}/></label>
    <button className="btn btn-p" disabled={pending}>{pending?'Thinking…':'Ask Lufuno'}</button>
  </form>
}

export default function Landing() {
  const root=useRef<HTMLElement>(null)
  useEffect(()=>{
    const previous=document.title
    const description=document.querySelector('meta[name="description"]')
    const old=description?.getAttribute('content') ?? ''
    document.title='Academixy: school management system for South African schools'
    description?.setAttribute('content','One online campus where students learn, teachers teach, parents follow and the office runs the day.')
    return ()=>{document.title=previous;description?.setAttribute('content',old)}
  },[])
  useEffect(()=>{
    const page=root.current!
    if(!window.IntersectionObserver || reduced()) return
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting){
        entry.target.classList.add('entered')
        observer.unobserve(entry.target)
      }
    })
    page.querySelectorAll('.flow,.ring,.bar,.grow-up').forEach(node=>observer.observe(node))
    return ()=>observer.disconnect()
  },[])
  return <main ref={root} className="ax-home page">
    <Hero/><SchoolDay/><Roles/><OneMark/><Subject/><Features/><SouthAfrica/>
    <Branding/><Pricing/><About/><Contact/><Footer/>
  </main>
}

function Header(){return (<header className="top">
      <a className="brand" href="#top"><img src="/excellence/academixy-icon-192.png" alt="" width={192} height={192} /><span><b>Academixy</b><small>EXCELLENCE IN EDUCATION</small></span></a>
      <nav aria-label="Main">
        <a href="#features">Features</a>
        <a href="#pricing">Pricing</a>
        <a href="#about">About</a>
        <a href="#contact">Contact</a>
      </nav>
      <span className="auth"><a href="/login">Sign In</a><a className="btn btn-p" href="/register">Sign Up</a></span>
    </header>)}

function Hero(){

  return (<section className="hero" id="top" onPointerMove={depth} onPointerLeave={resetDepth} onPointerCancel={resetDepth}>
    <picture><source type="image/webp" srcSet="/excellence/school-campus-480.webp 480w, /excellence/school-campus-840.webp 840w, /excellence/school-campus-1280.webp 1280w, /excellence/school-campus-1920.webp 1920w" sizes="100vw" /><img className="heroimg" src="/excellence/school-campus.jpg" alt="School campus from above, with a sports field, gardens and mountains behind" width={1920} height={1088} {...{fetchpriority:'high'}} /></picture>
    <div className="veil" aria-hidden="true" />
    <Header />
    <div className="herogrid">
      <div className="herotext">
        <span className="pill"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>South Africa's Premier School Platform</span>
        <h1>Elevate Your <em>School's</em> Excellence</h1>
        <p>The complete school management system. One online campus where students learn, teachers teach, parents follow and the office runs the day.</p>
        <div className="btns">
          <a className="btn btn-p" href="/register">Start Free Trial<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></a>
          <a className="btn btn-s" href="#action"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M7 4l13 8-13 8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Try Free Demo</a>
        </div>
        <ul className="ticks">
          <li><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>SASAMS Compliant</li>
          <li><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Multi-Campus Ready</li>
          <li><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Real-time Analytics</li>
        </ul>
      </div>
      <div className="heroapp">
        <div className="win ">
          <div className="winbar">
            <i />
            <i />
            <i />
            <span>Academixy Dashboard <b>Example school</b></span>
          </div>
          <div className="winbody">
            <div className="kpis">
              <div className="kpi">
                <span className="ibx" style={{"width": "38px", "height": "38px"}}><svg viewBox="0 0 24 24" width="19.0" height="19.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 13a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM2 20c0-4 3-6 6-6s6 2 6 6M15 20c0-2 1-4 3-4s4 1 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <b>1,247</b>
                <small>Students</small>
                <em>+12</em>
              </div>
              <div className="kpi">
                <span className="ibx" style={{"width": "38px", "height": "38px"}}><svg viewBox="0 0 24 24" width="19.0" height="19.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <b>48</b>
                <small>Classes</small>
                <em>+3</em>
              </div>
              <div className="kpi">
                <span className="ibx" style={{"width": "38px", "height": "38px"}}><svg viewBox="0 0 24 24" width="19.0" height="19.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <b>96.8%</b>
                <small>Attendance</small>
                <em>+2.3%</em>
              </div>
            </div>
            <div className="cap">
              <b>Weekly attendance</b>
              <small>This week</small>
            </div>
            <div className="cols">
              <span className="col"><span className="colbar"><span className="grow-up" style={{"height": "80%", "background": "#1FB75E"}} /></span><b>96%</b><small>Mon</small></span>
              <span className="col"><span className="colbar"><span className="grow-up" style={{"height": "70%", "background": "#A5DDBD"}} /></span><b>94%</b><small>Tue</small></span>
              <span className="col"><span className="colbar"><span className="grow-up" style={{"height": "90%", "background": "#1FB75E"}} /></span><b>98%</b><small>Wed</small></span>
              <span className="col"><span className="colbar"><span className="grow-up" style={{"height": "60%", "background": "#A5DDBD"}} /></span><b>92%</b><small>Thu</small></span>
              <span className="col"><span className="colbar"><span className="grow-up" style={{"height": "75%", "background": "#A5DDBD"}} /></span><b>95%</b><small>Fri</small></span>
            </div>
            <div className="rows">
              <div className="row">
                <span className="av" style={{"width": "34px", "height": "34px", "background": "#F6E3B4", "fontSize": "12px"}}>SJ</span>
                <span className="grow"><strong>New admission: Sarah Johnson</strong><small>Grade 10, 2 min ago</small></span>
                <span className="tag" style={{"background": "#E1F3E8", "color": "#126D38"}}>Review</span>
              </div>
              <div className="row">
                <span className="av" style={{"width": "34px", "height": "34px", "background": "#CFE0F1", "fontSize": "12px"}}>GM</span>
                <span className="grow"><strong>Parent meeting at 14:00</strong><small>Mrs G. Mokoena, 1 hour ago</small></span>
                <span className="tag" style={{"background": "#FBEFD2", "color": "#7A5510"}}>Today</span>
              </div>
            </div>
          </div>
        </div>
        <div className="toast t1">
          <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 4h14v16H5zM8 12l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <span><b>Register taken</b><small>Class 10A, 30 of 32 here</small></span>
        </div>
        <div className="toast t2">
          <span className="grade">A+</span>
          <span><b>Maths test released</b><small>Parents can see it</small></span>
        </div>
      </div>
    </div>
  </section>)
}

function SchoolDay(){
  const dayRef=useRef<HTMLElement>(null)
  const [choice,setChoice]=useState(1)
  const [paused,setPaused]=useState(false)
  function select(i:number){setChoice(i);setPaused(true)}
  useEffect(()=>{
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)')
    function stop(){if(motion.matches)setPaused(true)}
    stop()
    motion.addEventListener('change',stop)
    let timer:number|undefined
    const observer=new IntersectionObserver(([entry])=>{
      window.clearInterval(timer)
      if(entry.isIntersecting && !paused) timer=window.setInterval(()=>{
        if(!document.hidden && !motion.matches)setChoice(i=>(i+1)%6)
      },7000)
    })
    observer.observe(dayRef.current!)
    return ()=>{motion.removeEventListener('change',stop);observer.disconnect();window.clearInterval(timer)}
  },[paused])
  return (<section className="sec" id="action" ref={dayRef}>
    <div className="intro">
      <h2>See It in <em>Action</em></h2>
      <p>This is what one school day looks like on Academixy. Choose a time.</p>
    </div>
    <div id="day" className="times">
      <button type="button" className="time" data-pick="d:0" aria-pressed={choice === 0} onClick={() => select(0)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 5h16v12H4zM4 11h16M7 17v3M17 17v3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>06:40</b>
        <span>Bus</span>
      </button>
      <button type="button" className="time" data-pick="d:1" aria-pressed={choice === 1} onClick={() => select(1)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 4h14v16H5zM8 12l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>07:45</b>
        <span>Register</span>
      </button>
      <button type="button" className="time" data-pick="d:2" aria-pressed={choice === 2} onClick={() => select(2)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M3 6h12v12H3zM15 10l6-3v10l-6-3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>08:30</b>
        <span>Class</span>
      </button>
      <button type="button" className="time" data-pick="d:3" aria-pressed={choice === 3} onClick={() => select(3)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.500 13L7 22l5-3 5 3-1.500-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>11:15</b>
        <span>Marks</span>
      </button>
      <button type="button" className="time" data-pick="d:4" aria-pressed={choice === 4} onClick={() => select(4)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>14:00</b>
        <span>Message</span>
      </button>
      <button type="button" className="time" data-pick="d:5" aria-pressed={choice === 5} onClick={() => select(5)}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <b>16:30</b>
        <span>Progress</span>
      </button>
    </div><div className="playback"><button type="button" onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</button></div>
    <div data-panel="d0" hidden={choice !== 0}><div className="scene">
        <figure>
          <picture><source type="image/webp" srcSet="/excellence/school-campus-480.webp 480w, /excellence/school-campus-840.webp 840w, /excellence/school-campus-1280.webp 1280w, /excellence/school-campus-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/school-campus.jpg" alt="" style={{"objectPosition": "60% 60%"}} width={1920} height={1088} loading="lazy" decoding="async" /></picture>
          <figcaption>
            <h3>The bus is one stop away</h3>
            <p>Parents follow the route and know when to walk out.</p>
          </figcaption>
        </figure>
        <div className="sceneui"><div className="ui">
            <svg viewBox="0 0 440 210" role="img" aria-label="Bus route with the bus one stop away" className="fig">
              <rect width="440" height="210" rx="14" fill="#E6F1EA" />
              <path d="M0 60H440M0 150H440M90 0V210M250 0V210M370 0V210" stroke="#FFFFFF" strokeWidth="12" />
              <path d="M40 178V150H250V60H400" stroke="#1FB75E" strokeWidth="7" fill="none" strokeLinejoin="round" strokeLinecap="round" />
              <path d="M250 106V60H400" stroke="#9FB3A7" strokeWidth="7" fill="none" strokeLinejoin="round" strokeDasharray="2 13" strokeLinecap="round" />
              <circle cx="40" cy="178" r="9" fill="#126D38" />
              <circle cx="140" cy="150" r="9" fill="#126D38" />
              <circle cx="400" cy="60" r="12" fill="#E4A830" stroke="#FFFFFF" strokeWidth="4" />
              <g className="busgo" transform="translate(250 112)">
                <rect x="-23" y="-17" width="46" height="34" rx="9" fill="#141B17" />
                <path d="M-13 -7h26v9h-26zM-9 9v.01M9 9v.01" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </svg>
            <div className="cap">
              <b>4 minutes away</b>
              <small>Route 2, Main Road</small>
            </div>
          </div></div>
      </div></div>
    <div data-panel="d1" hidden={choice !== 1}><div className="scene">
        <figure>
          <picture><source type="image/webp" srcSet="/excellence/classroom-students-480.webp 480w, /excellence/classroom-students-840.webp 840w, /excellence/classroom-students-1280.webp 1280w, /excellence/classroom-students-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/classroom-students.jpg" alt="" style={{"objectPosition": "74% 50%"}} width={1920} height={1088} loading="lazy" decoding="async" /></picture>
          <figcaption>
            <h3>Everyone is counted by 08:00</h3>
            <p>The teacher taps a name. The office and parents know at once.</p>
          </figcaption>
        </figure>
        <div className="sceneui"><div className="ui">
            <div className="cap first">
              <b>Class 10A register</b>
              <small>8 here, 1 late, 1 away</small>
            </div>
            <div className="seats">
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#CFE8DA", "fontSize": "17px"}}>AK</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#F6E3B4", "fontSize": "17px"}}>BN</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#CFE0F1", "fontSize": "17px"}}>CD</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#F3D2CB", "fontSize": "17px"}}>DM</span><i style={{"background": "#E4A830"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#DDD7EE", "fontSize": "17px"}}>EP</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#CFE8DA", "fontSize": "17px"}}>FS</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#F6E3B4", "fontSize": "17px"}}>GT</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#CFE0F1", "fontSize": "17px"}}>HZ</span><i style={{"background": "#D9573F"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#F3D2CB", "fontSize": "17px"}}>IV</span><i style={{"background": "#1FB75E"}} /></span>
              <span className="seat"><span className="av" style={{"width": "46px", "height": "46px", "background": "#DDD7EE", "fontSize": "17px"}}>JM</span><i style={{"background": "#1FB75E"}} /></span>
            </div>
            <div className="keys">
              <span><i style={{"background": "#1FB75E"}} />Here</span>
              <span><i style={{"background": "#E4A830"}} />Late</span>
              <span><i style={{"background": "#D9573F"}} />Away</span>
            </div>
          </div></div>
      </div></div>
    <div data-panel="d2" hidden={choice !== 2}><div className="scene">
        <figure>
          <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" style={{"objectPosition": "50% 62%"}} width={1024} height={768} loading="lazy" decoding="async" /></picture>
          <figcaption>
            <h3>Class starts, in the room or online</h3>
            <p>Notes, slides and the live class sit in one place.</p>
          </figcaption>
        </figure>
        <div className="sceneui"><div className="ui">
            <div className="live">
              <picture><source type="image/webp" srcSet="/excellence/classroom-students-480.webp 480w, /excellence/classroom-students-840.webp 840w, /excellence/classroom-students-1280.webp 1280w, /excellence/classroom-students-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/classroom-students.jpg" alt="" width={1920} height={1088} loading="lazy" decoding="async" /></picture>
              <span className="onair">Live</span>
            </div>
            <div className="cap">
              <b>Mathematics, Grade 10</b>
              <small>28 joined</small>
            </div>
            <div className="btns tight">
              <span className="btn btn-p">Join class</span>
              <span className="btn btn-s">Open notes</span>
            </div>
          </div></div>
      </div></div>
    <div data-panel="d3" hidden={choice !== 3}><div className="scene">
        <figure>
          <picture><source type="image/webp" srcSet="/excellence/classroom-students-480.webp 480w, /excellence/classroom-students-840.webp 840w, /excellence/classroom-students-1280.webp 1280w, /excellence/classroom-students-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/classroom-students.jpg" alt="" style={{"objectPosition": "36% 50%"}} width={1920} height={1088} loading="lazy" decoding="async" /></picture>
          <figcaption>
            <h3>A test comes back with real feedback</h3>
            <p>Not only a number: what went well, and what to work on.</p>
          </figcaption>
        </figure>
        <div className="sceneui"><div className="ui">
            <div className="result">
              <span className="ring" style={{"width": "128px", "height": "128px"}}><svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#E3EAE6" strokeWidth="10" />
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#1FB75E" strokeWidth="10" strokeLinecap="round" strokeDasharray="238 264" />
                </svg><b style={{"fontSize": "31px"}}>18/20</b></span>
              <span><b>Quadratic equations</b><small>Class average 68%</small></span>
            </div>
            <div className="note good"><b>Went well</b>Clear working in every step.</div>
            <div className="note"><b>Work on</b>Check the sign when you factorise.</div>
          </div></div>
      </div></div>
    <div data-panel="d4" hidden={choice !== 4}><div className="scene">
        <figure>
          <picture><source type="image/webp" srcSet="/excellence/students-sports-480.webp 480w, /excellence/students-sports-840.webp 840w, /excellence/students-sports-1280.webp 1280w, /excellence/students-sports-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/students-sports.jpg" alt="" style={{"objectPosition": "50% 40%"}} width={1920} height={1088} loading="lazy" decoding="async" /></picture>
          <figcaption>
            <h3>The school asks. Parents answer.</h3>
            <p>One tap instead of a paper slip.</p>
          </figcaption>
        </figure>
        <div className="sceneui"><div className="ui">
            <div className="cap first">
              <b>Museum trip, 18 March</b>
              <small>May Riley go?</small>
            </div>
            <div className="btns tight">
              <span className="btn btn-p">Yes</span>
              <span className="btn btn-s">No</span>
            </div>
            <div className="cap">
              <b>44 of 62 parents answered</b>
              <small>71%</small>
            </div>
            <span className="bar" style={{"height": "14px"}}><span style={{"width": "71%", "background": "#1FB75E"}} /></span>
            <div className="stack">
              <span className="av" style={{"width": "40px", "height": "40px", "background": "#CFE8DA", "fontSize": "14px"}}>TM</span>
              <span className="av" style={{"width": "40px", "height": "40px", "background": "#F6E3B4", "fontSize": "14px"}}>LK</span>
              <span className="av" style={{"width": "40px", "height": "40px", "background": "#CFE0F1", "fontSize": "14px"}}>SN</span>
              <span className="av" style={{"width": "40px", "height": "40px", "background": "#F3D2CB", "fontSize": "14px"}}>PD</span>
              <span className="av" style={{"width": "40px", "height": "40px", "background": "#DDD7EE", "fontSize": "14px"}}>RB</span>
              <small>18 still to answer</small>
            </div>
          </div></div>
      </div></div>
    <div data-panel="d5" hidden={choice !== 5}><div className="scene">
        <figure>
          <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" style={{"objectPosition": "50% 62%"}} width={1024} height={768} loading="lazy" decoding="async" /></picture>
          <figcaption>
            <h3>Families see the whole term</h3>
            <p>Marks, attendance and homework on one page.</p>
          </figcaption>
        </figure>
        <div className="sceneui"><div className="ui">
            <div className="cap first">
              <b>Riley, Grade 10</b>
              <small>Term 1</small>
            </div>
            <div className="sub">
              <span>Mathematics</span>
              <b>82%</b>
              <span className="bar" style={{"height": "8px"}}><span style={{"width": "82%", "background": "#126D38"}} /></span>
            </div>
            <div className="sub">
              <span>English</span>
              <b>88%</b>
              <span className="bar" style={{"height": "8px"}}><span style={{"width": "88%", "background": "#1FB75E"}} /></span>
            </div>
            <div className="sub">
              <span>Science</span>
              <b>75%</b>
              <span className="bar" style={{"height": "8px"}}><span style={{"width": "75%", "background": "#3E8FC4"}} /></span>
            </div>
            <div className="sub">
              <span>History</span>
              <b>91%</b>
              <span className="bar" style={{"height": "8px"}}><span style={{"width": "91%", "background": "#E4A830"}} /></span>
            </div>
            <div className="cap">
              <b>Attendance 96%</b>
              <small>2 days away</small>
            </div>
          </div></div>
      </div></div>
  </section>)
}

function Roles(){
  const [choice,select]=useState(0)
  return (<section className="sec tint" id="roles">
    <div className="intro">
      <h2>One Platform, <em>Every Stakeholder</em></h2>
      <p>Choose who you are. The campus lights up with the places you use.</p>
    </div>
    <div className="roles">
      <div>
        <div className="rolelist">
          <button type="button" className="role" data-pick="r:0" aria-pressed={choice === 0} onClick={() => select(0)}>
            <span className="ibx" style={{"width": "46px", "height": "46px"}}><svg viewBox="0 0 24 24" width="23.0" height="23.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M3 21V8l9-5 9 5v13M8 21v-7h8v7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <span><b>Administrator</b><small>Full school oversight and management</small></span>
          </button>
          <button type="button" className="role" data-pick="r:1" aria-pressed={choice === 1} onClick={() => select(1)}>
            <span className="ibx" style={{"width": "46px", "height": "46px"}}><svg viewBox="0 0 24 24" width="23.0" height="23.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <span><b>Teacher</b><small>Classroom management and academics</small></span>
          </button>
          <button type="button" className="role" data-pick="r:2" aria-pressed={choice === 2} onClick={() => select(2)}>
            <span className="ibx" style={{"width": "46px", "height": "46px"}}><svg viewBox="0 0 24 24" width="23.0" height="23.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <span><b>Parent</b><small>Your child's progress and communication</small></span>
          </button>
          <button type="button" className="role" data-pick="r:3" aria-pressed={choice === 3} onClick={() => select(3)}>
            <span className="ibx" style={{"width": "46px", "height": "46px"}}><svg viewBox="0 0 24 24" width="23.0" height="23.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <span><b>Student</b><small>Learning portal and resources</small></span>
          </button>
        </div>
        <div data-panel="r0" hidden={choice !== 0}><ul className="can">
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 13a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM2 20c0-4 3-6 6-6s6 2 6 6M15 20c0-2 1-4 3-4s4 1 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Student &amp; Staff Management</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Reports &amp; Analytics</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2 2M16.400 16.400l2 2M5.600 18.400l2-2M16.400 7.600l2-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>System Configuration</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Multi-Campus Control</li>
          </ul></div>
        <div data-panel="r1" hidden={choice !== 1}><ul className="can">
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20l1-5L16 4l4 4L9 19z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Gradebook &amp; Marks</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 4h14v16H5zM8 12l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Attendance Tracking</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Assignment Management</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Parent Communication</li>
          </ul></div>
        <div data-panel="r2" hidden={choice !== 2}><ul className="can">
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Academic Progress</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Health &amp; Safety</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>School Communications</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Event Calendar</li>
          </ul></div>
        <div data-panel="r3" hidden={choice !== 3}><ul className="can">
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.500 13L7 22l5-3 5 3-1.500-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>My Grades &amp; Results</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Timetable &amp; Classes</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 4v16M10 4v16M14 5l5 15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Library Resources</li>
            <li><span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>Assignment Submissions</li>
          </ul></div>
      </div>
      <div className="campus">
        <CampusDrawing choice={choice}/>
        <div data-panel="r0" style={{"position": "absolute", "inset": "0"}} hidden={choice !== 0}><svg viewBox="90 -70 1110 930" aria-hidden="true">
            <g className="pin" style={{"transformOrigin": "661px 22px"}}>
              <path d="M661 22V-8" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="661" cy="22" r="5.500" fill="#141B17" />
              <rect x="525" y="-52" width="271" height="46" rx="10" fill="#141B17" stroke="#141B17" strokeWidth="1.500" />
              <text x="661" y="-22" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#FFFFFF">Admissions: 2 waiting</text>
            </g>
            <g className="pin" style={{"transformOrigin": "947px 279px"}}>
              <path d="M947 279V237" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="947" cy="279" r="5.500" fill="#141B17" />
              <rect x="828" y="193" width="238" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="947" y="223" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">45 of 48 registers</text>
            </g>
            <g className="pin" style={{"transformOrigin": "236px 367px"}}>
              <path d="M236 367V329" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="236" cy="367" r="5.500" fill="#141B17" />
              <rect x="179" y="285" width="114" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="236" y="315" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Notices</text>
            </g>
            <g className="pin" style={{"transformOrigin": "539px 572px"}}>
              <path d="M539 572V528" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="539" cy="572" r="5.500" fill="#141B17" />
              <rect x="448" y="484" width="182" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="539" y="514" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Buses on time</text>
            </g>
          </svg></div>
        <div data-panel="r1" style={{"position": "absolute", "inset": "0"}} hidden={choice !== 1}><svg viewBox="90 -70 1110 930" aria-hidden="true">
            <g className="pin" style={{"transformOrigin": "947px 279px"}}>
              <path d="M947 279V237" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="947" cy="279" r="5.500" fill="#141B17" />
              <rect x="856" y="193" width="182" height="46" rx="10" fill="#141B17" stroke="#141B17" strokeWidth="1.500" />
              <text x="947" y="223" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#FFFFFF">Take register</text>
            </g>
            <g className="pin" style={{"transformOrigin": "843px 468px"}}>
              <path d="M843 468V426" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="843" cy="468" r="5.500" fill="#141B17" />
              <rect x="735" y="382" width="215" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="843" y="412" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Start live class</text>
            </g>
            <g className="pin" style={{"transformOrigin": "419px 262px"}}>
              <path d="M419 262V228" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="419" cy="262" r="5.500" fill="#141B17" />
              <rect x="334" y="184" width="170" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="419" y="214" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Upload notes</text>
            </g>
            <g className="pin" style={{"transformOrigin": "236px 367px"}}>
              <path d="M236 367V329" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="236" cy="367" r="5.500" fill="#141B17" />
              <rect x="173" y="285" width="126" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="236" y="315" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Messages</text>
            </g>
          </svg></div>
        <div data-panel="r2" style={{"position": "absolute", "inset": "0"}} hidden={choice !== 2}><svg viewBox="90 -70 1110 930" aria-hidden="true">
            <g className="pin" style={{"transformOrigin": "947px 279px"}}>
              <path d="M947 279V237" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="947" cy="279" r="5.500" fill="#141B17" />
              <rect x="817" y="193" width="260" height="46" rx="10" fill="#141B17" stroke="#141B17" strokeWidth="1.500" />
              <text x="947" y="223" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#FFFFFF">Marks and attendance</text>
            </g>
            <g className="pin" style={{"transformOrigin": "661px 22px"}}>
              <path d="M661 22V-8" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="661" cy="22" r="5.500" fill="#141B17" />
              <rect x="564" y="-52" width="193" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="661" y="-22" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Health details</text>
            </g>
            <g className="pin" style={{"transformOrigin": "236px 367px"}}>
              <path d="M236 367V329" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="236" cy="367" r="5.500" fill="#141B17" />
              <rect x="123" y="285" width="226" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="236" y="315" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Answer the school</text>
            </g>
            <g className="pin" style={{"transformOrigin": "539px 572px"}}>
              <path d="M539 572V528" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="539" cy="572" r="5.500" fill="#141B17" />
              <rect x="425" y="484" width="226" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="539" y="514" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Where is the bus?</text>
            </g>
          </svg></div>
        <div data-panel="r3" style={{"position": "absolute", "inset": "0"}} hidden={choice !== 3}><svg viewBox="90 -70 1110 930" aria-hidden="true">
            <g className="pin" style={{"transformOrigin": "843px 468px"}}>
              <path d="M843 468V426" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="843" cy="468" r="5.500" fill="#141B17" />
              <rect x="769" y="382" width="148" height="46" rx="10" fill="#141B17" stroke="#141B17" strokeWidth="1.500" />
              <text x="843" y="412" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#FFFFFF">Join class</text>
            </g>
            <g className="pin" style={{"transformOrigin": "419px 262px"}}>
              <path d="M419 262V228" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="419" cy="262" r="5.500" fill="#141B17" />
              <rect x="317" y="184" width="204" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="419" y="214" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Notes and books</text>
            </g>
            <g className="pin" style={{"transformOrigin": "947px 279px"}}>
              <path d="M947 279V237" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="947" cy="279" r="5.500" fill="#141B17" />
              <rect x="884" y="193" width="126" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="947" y="223" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">My marks</text>
            </g>
            <g className="pin" style={{"transformOrigin": "687px 522px"}}>
              <path d="M687 522V470" stroke="#141B17" strokeWidth="2.500" />
              <circle cx="687" cy="522" r="5.500" fill="#141B17" />
              <rect x="613" y="426" width="148" height="46" rx="10" fill="#FFFFFF" stroke="#C6D2CB" strokeWidth="1.500" />
              <text x="687" y="456" textAnchor="middle" fontFamily="AxInter, sans-serif" fontSize="20" fontWeight="600" fill="#141B17">Sports day</text>
            </g>
          </svg></div>
      </div>
    </div>
  </section>)
}

function OneMark(){

  return (<section className="night">
    <h2>A teacher marks once. Everyone who needs it knows.</h2>
    <div className="flow">
      <div className="flowc">
        <div className="flowh">
          <span className="ibx" style={{"width": "42px", "height": "42px"}}><svg viewBox="0 0 24 24" width="21.0" height="21.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20l1-5L16 4l4 4L9 19z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <b>Teacher enters the mark</b>
        </div>
        <div className="row">
          <span className="av" style={{"width": "42px", "height": "42px", "background": "#CFE8DA", "fontSize": "15px"}}>RD</span>
          <span className="grow"><strong>Riley Dlamini</strong><small>Quadratic equations</small></span>
          <span className="entry"><span>18</span></span>
        </div>
        <div className="row">
          <span className="av" style={{"width": "42px", "height": "42px", "background": "#F6E3B4", "fontSize": "15px"}}>SN</span>
          <span className="grow"><strong>Sipho Nkosi</strong><small>Quadratic equations</small></span>
          <span className="entry empty" />
        </div>
        <div className="row">
          <span className="av" style={{"width": "42px", "height": "42px", "background": "#CFE0F1", "fontSize": "15px"}}>AP</span>
          <span className="grow"><strong>Aisha Patel</strong><small>Quadratic equations</small></span>
          <span className="entry empty" />
        </div>
      </div>
      <span className="arr" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="#E4A830" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <div className="flowc">
        <div className="flowh">
          <span className="ibx" style={{"width": "42px", "height": "42px"}}><svg viewBox="0 0 24 24" width="21.0" height="21.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <b>Student sees feedback</b>
        </div>
        <div className="mid">
          <span className="ring" style={{"width": "120px", "height": "120px"}}><svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="42" fill="none" stroke="#E3EAE6" strokeWidth="10" />
              <circle cx="50" cy="50" r="42" fill="none" stroke="#1FB75E" strokeWidth="10" strokeLinecap="round" strokeDasharray="238 264" />
            </svg><b style={{"fontSize": "29px"}}>90%</b></span>
          <small>Your best result this term</small>
        </div>
      </div>
      <span className="arr" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="#E4A830" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <div className="flowc">
        <div className="flowh">
          <span className="ibx" style={{"width": "42px", "height": "42px"}}><svg viewBox="0 0 24 24" width="21.0" height="21.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <b>Parent sees progress</b>
        </div>
        <div className="sub">
          <span>Mathematics</span>
          <b>90%</b>
          <span className="bar" style={{"height": "8px"}}><span style={{"width": "90%", "background": "#1FB75E"}} /></span>
        </div>
        <div className="sub">
          <span>Science</span>
          <b>75%</b>
          <span className="bar" style={{"height": "8px"}}><span style={{"width": "75%", "background": "#3E8FC4"}} /></span>
        </div>
        <div className="sub">
          <span>History</span>
          <b>58%</b>
          <span className="bar" style={{"height": "8px"}}><span style={{"width": "58%", "background": "#E4A830"}} /></span>
        </div>
      </div>
      <span className="arr" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="#E4A830" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <div className="flowc">
        <div className="flowh">
          <span className="ibx" style={{"width": "42px", "height": "42px"}}><svg viewBox="0 0 24 24" width="21.0" height="21.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M3 21V8l9-5 9 5v13M8 21v-7h8v7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <b>Office sees the class</b>
        </div>
        <svg viewBox="0 0 230 128" className="fig" role="img" aria-label="Class average rising over five tests">
          <path d="M6 122H224M6 82H224M6 42H224" stroke="#E3EAE6" strokeWidth="2" />
          <path d="M14 100L62 88L110 92L158 58L214 32V122H14z" fill="#E1F3E8" />
          <path d="M14 100L62 88L110 92L158 58L214 32" fill="none" stroke="#1FB75E" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="214" cy="32" r="8" fill="#126D38" />
        </svg>
        <div className="cap">
          <b>Class average 74%</b>
          <small>Up 6%</small>
        </div>
      </div>
    </div>
  </section>)
}

function Subject(){
  const [choice,select]=useState(0)
  return (<section id="subject" className="sec">
    <div className="intro">
      <h2>Open a subject. <em>Everything is inside.</em></h2>
      <p> Students and teachers work from one page. No hunting through menus.</p>
    </div>
    <div className="win big">
      <div className="winbar">
        <i />
        <i />
        <i />
        <span>Mathematics, Grade 10 <b>Mrs T. Naidoo</b></span>
      </div>
      <div className="winbody"><div className="subj">
          <div className="subjnav">
            <button type="button" className="stab" data-pick="s:0" aria-pressed={choice === 0} onClick={() => select(0)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 22V3h13l-3 5 3 5H5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Course guide</button>
            <button type="button" className="stab" data-pick="s:1" aria-pressed={choice === 1} onClick={() => select(1)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M3 6h7l2 3h9v10H3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Notes and slides</button>
            <button type="button" className="stab" data-pick="s:2" aria-pressed={choice === 2} onClick={() => select(2)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M3 6h12v12H3zM15 10l6-3v10l-6-3z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Live class</button>
            <button type="button" className="stab" data-pick="s:3" aria-pressed={choice === 3} onClick={() => select(3)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Timetable</button>
            <button type="button" className="stab" data-pick="s:4" aria-pressed={choice === 4} onClick={() => select(4)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Assignments</button>
            <button type="button" className="stab" data-pick="s:5" aria-pressed={choice === 5} onClick={() => select(5)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Tests</button>
            <button type="button" className="stab" data-pick="s:6" aria-pressed={choice === 6} onClick={() => select(6)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.500 13L7 22l5-3 5 3-1.500-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Results</button>
            <button type="button" className="stab" data-pick="s:7" aria-pressed={choice === 7} onClick={() => select(7)}><svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 4h14v16H5zM8 12l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Attendance</button>
          </div>
          <div className="subjmain">
            <picture><source type="image/webp" srcSet="/excellence/classroom-students-480.webp 480w, /excellence/classroom-students-840.webp 840w, /excellence/classroom-students-1280.webp 1280w, /excellence/classroom-students-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/classroom-students.jpg" alt="High school learners in uniform working with books and tablets" width={1920} height={1088} loading="lazy" decoding="async" /></picture>
            <div data-panel="s0" hidden={choice !== 0}>
              <h3>Course guide</h3>
              <p>What you will learn, week by week, and how marks count.</p>
              <div className="ui flat"><div className="guide">
                  <div>
                    <b>Weeks 1 to 3</b>
                    <span style={{"width": "34%", "marginLeft": "0%", "background": "#CFE8DA"}}>Algebra</span>
                  </div>
                  <div>
                    <b>Weeks 4 to 6</b>
                    <span style={{"width": "38%", "marginLeft": "22%", "background": "#F6E3B4"}}>Functions</span>
                  </div>
                  <div>
                    <b>Weeks 7 to 9</b>
                    <span style={{"width": "38%", "marginLeft": "44%", "background": "#CFE0F1"}}>Geometry</span>
                  </div>
                  <div>
                    <b>Week 10</b>
                    <span style={{"width": "26%", "marginLeft": "74%", "background": "#F3D2CB"}}>Test</span>
                  </div>
                </div></div>
            </div>
            <div data-panel="s1" hidden={choice !== 1}>
              <h3>Notes and slides</h3>
              <p>Textbooks, notes, slides and past papers in folders.</p>
              <div className="ui flat">
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Textbook, chapter 4</strong><small>Quadratic equations</small></span>
                  <span className="tag" style={{"background": "#EEF3F0", "color": "#4C5751"}}>PDF</span>
                </div>
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Lesson 12 slides</strong><small>Factorising</small></span>
                  <span className="tag" style={{"background": "#EEF3F0", "color": "#4C5751"}}>PPTX</span>
                </div>
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 4v16M10 4v16M14 5l5 15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Past papers 2024 to 2026</strong><small>6 papers with answers</small></span>
                  <span className="tag" style={{"background": "#EEF3F0", "color": "#4C5751"}}>Folder</span>
                </div>
              </div>
            </div>
            <div data-panel="s2" hidden={choice !== 2}>
              <h3>Live class</h3>
              <p>Join from the classroom or from home. Recordings stay here.</p>
              <div className="ui flat"><div className="live wide">
                  <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" width={1024} height={768} loading="lazy" decoding="async" /></picture>
                  <span className="onair">Live</span>
                </div></div>
            </div>
            <div data-panel="s3" hidden={choice !== 3}>
              <h3>Timetable</h3>
              <p>Your week, built from your subjects. Print it in one click.</p>
              <div className="ui flat"><div className="week">
                  <b style={{"gridColumn": "1", "gridRow": "1"}}>Mon</b>
                  <b style={{"gridColumn": "2", "gridRow": "1"}}>Tue</b>
                  <b style={{"gridColumn": "3", "gridRow": "1"}}>Wed</b>
                  <b style={{"gridColumn": "4", "gridRow": "1"}}>Thu</b>
                  <b style={{"gridColumn": "5", "gridRow": "1"}}>Fri</b>
                  <span style={{"gridColumn": "1", "gridRow": "2", "background": "#CFE8DA"}}>Maths</span>
                  <span style={{"gridColumn": "2", "gridRow": "2", "background": "#CFE0F1"}}>English</span>
                  <span style={{"gridColumn": "3", "gridRow": "2", "background": "#CFE8DA"}}>Maths</span>
                  <span style={{"gridColumn": "4", "gridRow": "2", "background": "#DDD7EE"}}>Science</span>
                  <span style={{"gridColumn": "5", "gridRow": "2", "background": "#F6E3B4"}}>History</span>
                  <span style={{"gridColumn": "1", "gridRow": "3", "background": "#DDD7EE"}}>Science</span>
                  <span style={{"gridColumn": "2", "gridRow": "3", "background": "#CFE8DA"}}>Maths</span>
                  <span style={{"gridColumn": "3", "gridRow": "3", "background": "#F3D2CB"}}>Art</span>
                  <span style={{"gridColumn": "4", "gridRow": "3", "background": "#CFE0F1"}}>English</span>
                  <span style={{"gridColumn": "5", "gridRow": "3", "background": "#CFE8DA"}}>Maths</span>
                </div></div>
            </div>
            <div data-panel="s4" hidden={choice !== 4}>
              <h3>Assignments</h3>
              <p>See what is due, hand in and get feedback.</p>
              <div className="ui flat">
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Worksheet 6</strong><small>Due Friday 23:59</small></span>
                  <span className="tag" style={{"background": "#FBEFD2", "color": "#7A5510"}}>Due</span>
                </div>
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Worksheet 5</strong><small>Handed in 12 March</small></span>
                  <span className="tag" style={{"background": "#E1F3E8", "color": "#126D38"}}>Handed in</span>
                </div>
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M6 2h9l4 4v16H6zM14 2v5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Project: bridges</strong><small>Marked 88%</small></span>
                  <span className="tag" style={{"background": "#E1F3E8", "color": "#126D38"}}>Marked</span>
                </div>
              </div>
            </div>
            <div data-panel="s5" hidden={choice !== 5}>
              <h3>Tests</h3>
              <p>Dates, rooms and what to study.</p>
              <div className="ui flat">
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Test 2: functions</strong><small>19 March, 10:00, Room B14</small></span>
                  <span className="tag" style={{"background": "#FBEFD2", "color": "#7A5510"}}>11 days</span>
                </div>
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>June exam</strong><small>31 May, 09:00, Main hall</small></span>
                  <span className="tag" style={{"background": "#EEF3F0", "color": "#4C5751"}}>June</span>
                </div>
                <div className="row">
                  <span className="ibx" style={{"width": "40px", "height": "40px"}}><svg viewBox="0 0 24 24" width="20.0" height="20.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  <span className="grow"><strong>Test 1: algebra</strong><small>18 out of 20</small></span>
                  <span className="tag" style={{"background": "#E1F3E8", "color": "#126D38"}}>Released</span>
                </div>
              </div>
            </div>
            <div data-panel="s6" hidden={choice !== 6}>
              <h3>Results</h3>
              <p>Every mark, the average and what to improve.</p>
              <div className="ui flat"><div className="result">
                  <span className="ring" style={{"width": "128px", "height": "128px"}}><svg viewBox="0 0 100 100" aria-hidden="true">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="#E3EAE6" strokeWidth="10" />
                      <circle cx="50" cy="50" r="42" fill="none" stroke="#1FB75E" strokeWidth="10" strokeLinecap="round" strokeDasharray="216 264" />
                    </svg><b style={{"fontSize": "31px"}}>82%</b></span>
                  <span className="grow"><div className="sub">
                      <span>Assignments</span>
                      <b>88%</b>
                      <span className="bar" style={{"height": "8px"}}><span style={{"width": "88%", "background": "#1FB75E"}} /></span>
                    </div><div className="sub">
                      <span>Tests</span>
                      <b>90%</b>
                      <span className="bar" style={{"height": "8px"}}><span style={{"width": "90%", "background": "#126D38"}} /></span>
                    </div><div className="sub">
                      <span>Projects</span>
                      <b>68%</b>
                      <span className="bar" style={{"height": "8px"}}><span style={{"width": "68%", "background": "#E4A830"}} /></span>
                    </div></span>
                </div></div>
            </div>
            <div data-panel="s7" hidden={choice !== 7}>
              <h3>Attendance</h3>
              <p>Days here, late and away for this subject.</p>
              <div className="ui flat">
                <div className="days">
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#E4A830"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#D9573F"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#E4A830"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                  <i style={{"background": "#8FD6AC"}} />
                </div>
                <div className="cap">
                  <b>37 of 40 classes on time</b>
                  <small>2 late, 1 away</small>
                </div>
              </div>
            </div>
          </div>
        </div></div>
    </div>
  </section>)
}

function Features(){

  return (<section className="sec tint" id="features">
    <div className="intro">
      <h2>Everything You Need to <em>Run Your School</em></h2>
      <p>A suite of modules designed for South African schools. All integrated, all connected, all in one platform.</p>
    </div>
    <div className="feats">
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="40" y="14" width="200" height="30" rx="8" fill="#FFFFFF" />
          <circle cx="58" cy="29" r="9" fill="#CFE8DA" />
          <rect x="76" y="25" width="64" height="8" rx="4" fill="#CBD8D1" />
          <rect x="196" y="22" width="32" height="14" rx="7" fill="#1FB75E" />
          <rect x="40" y="51" width="200" height="30" rx="8" fill="#FFFFFF" />
          <circle cx="58" cy="66" r="9" fill="#F6E3B4" />
          <rect x="76" y="62" width="72" height="8" rx="4" fill="#CBD8D1" />
          <rect x="196" y="59" width="32" height="14" rx="7" fill="#1FB75E" />
          <rect x="40" y="88" width="200" height="30" rx="8" fill="#FFFFFF" />
          <circle cx="58" cy="103" r="9" fill="#CFE0F1" />
          <rect x="76" y="99" width="80" height="8" rx="4" fill="#CBD8D1" />
          <rect x="196" y="96" width="32" height="14" rx="7" fill="#E4A830" />
        </svg>
        <div>
          <h3>Student Management</h3>
          <p>Complete student lifecycle from admission to graduation. Track academics, attendance, and achievements.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="78" y="10" width="124" height="122" rx="8" fill="#FFFFFF" />
          <rect x="92" y="24" width="50" height="9" rx="4" fill="#141B17" />
          <rect x="92" y="46" width="38" height="7" rx="3" fill="#CBD8D1" />
          <rect x="138" y="46" width="48" height="7" rx="3" fill="#E3EAE6" />
          <rect x="138" y="46" width="40" height="7" rx="3" fill="#1FB75E" />
          <rect x="92" y="66" width="38" height="7" rx="3" fill="#CBD8D1" />
          <rect x="138" y="66" width="48" height="7" rx="3" fill="#E3EAE6" />
          <rect x="138" y="66" width="34" height="7" rx="3" fill="#126D38" />
          <rect x="92" y="86" width="38" height="7" rx="3" fill="#CBD8D1" />
          <rect x="138" y="86" width="48" height="7" rx="3" fill="#E3EAE6" />
          <rect x="138" y="86" width="44" height="7" rx="3" fill="#E4A830" />
          <rect x="92" y="106" width="38" height="7" rx="3" fill="#CBD8D1" />
          <rect x="138" y="106" width="48" height="7" rx="3" fill="#E3EAE6" />
          <rect x="138" y="106" width="28" height="7" rx="3" fill="#1FB75E" />
          <circle cx="196" cy="26" r="17" fill="#E4A830" />
          <text x="196" y="31" fontFamily="AxInter, sans-serif" fontSize="14" fontWeight="700" fill="#141B17" textAnchor="middle">A+</text>
        </svg>
        <div>
          <h3>Academic Excellence</h3>
          <p>Gradebook, report cards, CAPS curriculum alignment and performance analytics.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="28" y="14" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="28" y="51" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="28" y="88" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="74" y="14" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="74" y="51" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="74" y="88" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="120" y="14" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="120" y="51" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="120" y="88" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="166" y="14" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="166" y="51" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="166" y="88" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="212" y="14" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="212" y="51" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="212" y="88" width="40" height="31" rx="6" fill="#FFFFFF" />
          <rect x="28" y="14" width="40" height="68" rx="6" fill="#8FD6AC" />
          <rect x="74" y="51" width="40" height="31" rx="6" fill="#F0CE7E" />
          <rect x="120" y="14" width="40" height="31" rx="6" fill="#A9CBE8" />
          <rect x="166" y="51" width="40" height="68" rx="6" fill="#8FD6AC" />
          <rect x="212" y="14" width="40" height="31" rx="6" fill="#E7AFA3" />
          <rect x="120" y="88" width="40" height="31" rx="6" fill="#C3B9E0" />
        </svg>
        <div>
          <h3>Smart Timetabling</h3>
          <p>Create and manage class timetables, exam schedules and school events.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="34" y="16" width="128" height="38" rx="12" fill="#FFFFFF" />
          <rect x="48" y="28" width="88" height="7" rx="3" fill="#CBD8D1" />
          <rect x="48" y="40" width="56" height="6" rx="3" fill="#E3EAE6" />
          <rect x="118" y="66" width="128" height="48" rx="12" fill="#1FB75E" />
          <rect x="134" y="80" width="84" height="7" rx="3" fill="#FFFFFF" />
          <rect x="134" y="94" width="52" height="7" rx="3" fill="#C9F0D8" />
          <circle cx="48" cy="92" r="16" fill="#F6E3B4" />
          <circle cx="80" cy="92" r="16" fill="#CFE0F1" />
        </svg>
        <div>
          <h3>Communication Suite</h3>
          <p>In-app messages and notices with replies you can count. SMS and email sending is planned.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="30" y="12" width="220" height="112" rx="8" fill="#FFFFFF" />
          <path d="M46 104H234" fill="none" stroke="#CBD8D1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="54" y="78" width="14" height="26" rx="3" fill="#CFE8DA" />
          <rect x="78" y="66" width="14" height="38" rx="3" fill="#CFE8DA" />
          <rect x="102" y="70" width="14" height="34" rx="3" fill="#CFE8DA" />
          <rect x="126" y="52" width="14" height="52" rx="3" fill="#CFE8DA" />
          <rect x="150" y="56" width="14" height="48" rx="3" fill="#CFE8DA" />
          <rect x="174" y="38" width="14" height="66" rx="3" fill="#CFE8DA" />
          <rect x="198" y="30" width="14" height="74" rx="3" fill="#CFE8DA" />
          <path d="M60 72L84 62L108 66L132 46L156 50L180 34L204 24" fill="none" stroke="#126D38" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="204" cy="24" r="6" fill="#E4A830" />
        </svg>
        <div>
          <h3>Analytics &amp; Reports</h3>
          <p>Dashboards and downloadable reports for your school.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="48" y="28" width="22" height="84" rx="3" fill="#126D38" />
          <rect x="52" y="40" width="14" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="74" y="18" width="18" height="94" rx="3" fill="#E4A830" />
          <rect x="78" y="30" width="10" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="96" y="34" width="24" height="78" rx="3" fill="#3E8FC4" />
          <rect x="100" y="46" width="16" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="124" y="22" width="18" height="90" rx="3" fill="#1FB75E" />
          <rect x="128" y="34" width="10" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="146" y="30" width="26" height="82" rx="3" fill="#B4503C" />
          <rect x="150" y="42" width="18" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="176" y="16" width="20" height="96" rx="3" fill="#126D38" />
          <rect x="180" y="28" width="12" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="200" y="36" width="24" height="76" rx="3" fill="#7B6CB0" />
          <rect x="204" y="48" width="16" height="4" rx="2" fill="#FFFFFF" opacity=".6" />
          <rect x="30" y="112" width="220" height="8" rx="3" fill="#8B6A48" />
        </svg>
        <div>
          <h3>Library System</h3>
          <p>Digital catalogue, borrowing management and e-learning resources.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="24" y="12" width="232" height="112" rx="8" fill="#DCEBE2" />
          <path d="M24 48H256M92 12V124M186 12V124" fill="none" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M44 104H92V48H186V84H232" fill="none" stroke="#1FB75E" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="44" cy="104" r="7" fill="#126D38" />
          <circle cx="232" cy="84" r="9" fill="#E4A830" stroke="#FFFFFF" strokeWidth="3" />
          <rect x="120" y="34" width="38" height="28" rx="7" fill="#141B17" />
          <path d="M128 43h22v7h-22z" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <h3>Transport Tracking</h3>
          <p>Route management, live GPS tracking and parent notifications for student safety.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="36" y="14" width="208" height="48" rx="10" fill="#FFFFFF" />
          <rect x="36" y="72" width="208" height="48" rx="10" fill="#FFFFFF" />
          <circle cx="62" cy="38" r="14" fill="#CFE8DA" />
          <path d="M56 38l4 5 8-10" fill="none" stroke="#126D38" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="86" y="30" width="80" height="7" rx="3" fill="#CBD8D1" />
          <rect x="86" y="43" width="50" height="6" rx="3" fill="#E3EAE6" />
          <text x="228" y="44" fontFamily="AxInter, sans-serif" fontSize="18" fontWeight="700" fill="#126D38" textAnchor="end">+5</text>
          <circle cx="62" cy="96" r="14" fill="#F3D2CB" />
          <path d="M62 89v8M62 103v.1" fill="none" stroke="#A53A26" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="86" y="88" width="66" height="7" rx="3" fill="#CBD8D1" />
          <rect x="86" y="101" width="44" height="6" rx="3" fill="#E3EAE6" />
          <text x="228" y="102" fontFamily="AxInter, sans-serif" fontSize="18" fontWeight="700" fill="#A53A26" textAnchor="end">-2</text>
        </svg>
        <div>
          <h3>Discipline &amp; Conduct</h3>
          <p>Behaviour tracking, incident management and merit and demerit systems.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="46" y="12" width="188" height="112" rx="10" fill="#FFFFFF" />
          <circle cx="78" cy="44" r="18" fill="#CFE8DA" />
          <rect x="106" y="34" width="72" height="8" rx="4" fill="#141B17" />
          <rect x="106" y="48" width="46" height="7" rx="3" fill="#CBD8D1" />
          <rect x="60" y="76" width="160" height="34" rx="8" fill="#F8E0DA" />
          <path d="M80 100s-12-7-12-14a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 7-12 14-12 14z" fill="#B4503C" />
          <text x="104" y="98" fontFamily="AxInter, sans-serif" fontSize="13" fontWeight="600" fill="#7E2B1B" textAnchor="start">Allergy: peanuts</text>
        </svg>
        <div>
          <h3>Health Records</h3>
          <p>Medical history, vaccination tracking and clinic management.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig"><g transform="translate(-196 -16) scale(.44)">
            <polygon points="569.9,130.5 647.8,175.5 647.8,235.5 569.9,190.5" fill="#ede5d8" />
            <polygon points="717.9,135.0 647.8,175.5 647.8,235.5 717.9,195.0" fill="#ccc5ba" />
            <polygon points="640.0,90.0 717.9,135.0 647.8,175.5 569.9,130.5" fill="#fff8ec" />
            <polygon points="578.9,155.2 593.2,163.5 593.2,183.0 578.9,174.8" fill="#8FD0F5" />
            <polygon points="602.3,168.8 616.6,177.0 616.6,196.5 602.3,188.2" fill="#8FD0F5" />
            <polygon points="625.7,182.2 640.0,190.5 640.0,210.0 625.7,201.8" fill="#8FD0F5" />
            <polygon points="597.1,66.8 690.7,120.8 733.5,135.0 640.0,81.0" fill="#3ac071" />
            <polygon points="597.1,66.8 690.7,120.8 647.8,184.5 554.3,130.5" fill="#1FB75E" />
            <polygon points="690.7,120.8 647.8,184.5 733.5,135.0" fill="#188f49" />
            <polygon points="684.2,196.5 762.1,241.5 762.1,301.5 684.2,256.5" fill="#ede5d8" />
            <polygon points="832.3,201.0 762.1,241.5 762.1,301.5 832.3,261.0" fill="#ccc5ba" />
            <polygon points="754.3,156.0 832.3,201.0 762.1,241.5 684.2,196.5" fill="#fff8ec" />
            <polygon points="693.3,221.2 707.5,229.5 707.5,249.0 693.3,240.8" fill="#8FD0F5" />
            <polygon points="716.6,234.8 730.9,243.0 730.9,262.5 716.6,254.2" fill="#8FD0F5" />
            <polygon points="740.0,248.2 754.3,256.5 754.3,276.0 740.0,267.8" fill="#8FD0F5" />
            <polygon points="711.4,132.8 805.0,186.8 847.8,201.0 754.3,147.0" fill="#e7b249" />
            <polygon points="711.4,132.8 805.0,186.8 762.1,250.5 668.6,196.5" fill="#E4A830" />
            <polygon points="805.0,186.8 762.1,250.5 847.8,201.0" fill="#b28325" />
            <polygon points="798.5,262.5 876.4,307.5 876.4,367.5 798.5,322.5" fill="#ede5d8" />
            <polygon points="946.6,267.0 876.4,307.5 876.4,367.5 946.6,327.0" fill="#ccc5ba" />
            <polygon points="868.6,222.0 946.6,267.0 876.4,307.5 798.5,262.5" fill="#fff8ec" />
            <polygon points="807.6,287.2 821.9,295.5 821.9,315.0 807.6,306.8" fill="#8FD0F5" />
            <polygon points="831.0,300.8 845.2,309.0 845.2,328.5 831.0,320.2" fill="#8FD0F5" />
            <polygon points="854.3,314.2 868.6,322.5 868.6,342.0 854.3,333.8" fill="#8FD0F5" />
            <polygon points="825.8,198.8 919.3,252.8 962.2,267.0 868.6,213.0" fill="#559ccb" />
            <polygon points="825.8,198.8 919.3,252.8 876.4,316.5 782.9,262.5" fill="#3E8FC4" />
            <polygon points="919.3,252.8 876.4,316.5 962.2,267.0" fill="#307099" />
          </g></svg>
        <div>
          <h3>Multi-Campus</h3>
          <p>One view for school groups, with settings for each campus.</p>
        </div>
      </article>
      <article className="feat">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="28" y="36" width="84" height="60" rx="12" fill="#FFFFFF" />
          <image href="/excellence/academixy-icon-192.png" x="48" y="44" width="44" height="44" />
          <rect x="168" y="36" width="84" height="60" rx="12" fill="#FFFFFF" />
          <text x="210" y="71" fontFamily="AxInter, sans-serif" fontSize="14" fontWeight="700" fill="#141B17" textAnchor="middle">SASAMS</text>
          <path d="M120 56h36l-8-7M160 78h-36l8 7" fill="none" stroke="#1FB75E" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div>
          <h3>SASAMS Integration</h3>
          <p>Sync with the South African School Administration and Management System.</p>
        </div>
      </article>
      <article className="feat soon">
        <svg viewBox="0 0 280 132" aria-hidden="true" className="vig">
          <rect x="62" y="12" width="156" height="112" rx="10" fill="#FFFFFF" />
          <text x="78" y="38" fontFamily="AxInter, sans-serif" fontSize="14" fontWeight="600" fill="#141B17" textAnchor="start">Invoice</text>
          <rect x="78" y="52" width="62" height="7" rx="3" fill="#CBD8D1" />
          <rect x="172" y="52" width="30" height="7" rx="3" fill="#CBD8D1" />
          <rect x="78" y="69" width="62" height="7" rx="3" fill="#CBD8D1" />
          <rect x="172" y="69" width="30" height="7" rx="3" fill="#CBD8D1" />
          <rect x="78" y="86" width="62" height="7" rx="3" fill="#CBD8D1" />
          <rect x="172" y="86" width="30" height="7" rx="3" fill="#CBD8D1" />
          <rect x="78" y="104" width="124" height="2" rx="1" fill="#CBD8D1" />
        </svg>
        <div>
          <h3>Financial Hub<span className="tag" style={{"background": "#EEF3F0", "color": "#4C5751"}}>Planned</span></h3>
          <p>Fees, invoices and accounting for your school.</p>
        </div>
      </article>
    </div>
  </section>)
}

function SouthAfrica(){

  return (<section className="photo">
    <picture><source type="image/webp" srcSet="/excellence/students-sports-480.webp 480w, /excellence/students-sports-840.webp 840w, /excellence/students-sports-1280.webp 1280w, /excellence/students-sports-1920.webp 1920w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/students-sports.jpg" alt="Eight children in school uniform laughing and running after footballs on a school field" width={1920} height={1088} loading="lazy" decoding="async" /></picture>
    <div className="facts">
      <h2>Made in South Africa, for our schools</h2>
      <div>
        <div>
          <b>11</b>
          <span>modules ready today, with more planned</span>
        </div>
        <div>
          <b>9</b>
          <span>roles, each with its own view</span>
        </div>
        <div>
          <b>1</b>
          <span>campus for the whole school</span>
        </div>
        <div>
          <b>30 days</b>
          <span>free to try everything</span>
        </div>
      </div>
    </div>
  </section>)
}

function Branding(){
  const [choice,setChoice]=useState(0)
  const [logo,setLogo]=useState('')
  const [accent,setAccent]=useState('#126D38')
  const picker=useRef<HTMLInputElement>(null)
  function select(index:number){seq.current++;setChoice(index);fail('')}
  function chooseFile(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0]
    if(file)void preview(file)
    e.target.value=''
  }
 const [error,fail]=useState('')
 const seq=useRef(0)
 async function preview(file:File){
   const id=++seq.current
   try{
     if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>2097152)throw Error()
     const image=await createImageBitmap(file)
     const c=document.createElement('canvas')
     c.width=c.height=144
     const ctx=c.getContext('2d')!
     const scale=144/Math.max(image.width,image.height)
     ctx.drawImage(image,72-image.width*scale/2,72-image.height*scale/2,image.width*scale,image.height*scale)
     image.close()
     const pixels=ctx.getImageData(0,0,144,144).data
     const counts=new Map<string,number>()
     for(let j=0;j<pixels.length;j+=4){
       const rgb=Array.from(pixels.slice(j,j+3))
       if(pixels[j+3]<160||Math.min(...rgb)>210)continue
       const key='rgb('+rgb.map(x=>Math.min(114,Math.floor(x/16)*16)).join(',')+')'
       counts.set(key,(counts.get(key)||0)+1)
     }
     if(id===seq.current){setAccent([...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]||'#136b4a');setLogo(c.toDataURL());setChoice(3);fail('')}
   }catch{if(id===seq.current)fail('Choose a PNG, JPEG or WebP up to 2 MB.')}
 }

  return (<section className="sec colours">
    <div>
      <h2>Add your logo.<br /> <em>The campus wears your colours.</em></h2>
      <p className="lead">Buttons, menus, timetables and report PDFs all follow your school badge.</p>
      <div className="logos">
        <button type="button" className="logo" data-pick="c:0" aria-pressed={choice === 0} onClick={() => select(0)}>
          <img src="/excellence/academixy-icon-192.png" alt="" width="62" height="62" />
          <b>Academixy</b>
        </button>
        <button type="button" className="logo" data-pick="c:1" aria-pressed={choice === 1} onClick={() => select(1)}>
          <svg viewBox="0 0 64 64" width="62" height="62" aria-hidden="true">
            <path d="M8 6h48v26c0 16-14 24-24 28C22 56 8 48 8 32z" fill="#17407A" />
            <path d="M32 16v30M20 28h24" stroke="#E4A830" strokeWidth="6" />
          </svg>
          <b>Kingsway High</b>
        </button>
        <button type="button" className="logo" data-pick="c:2" aria-pressed={choice === 2} onClick={() => select(2)}>
          <svg viewBox="0 0 64 64" width="62" height="62" aria-hidden="true">
            <circle cx="32" cy="32" r="27" fill="#9E2140" />
            <path d="M18 40V24l14 8 14-8v16l-14 8z" fill="#FFFFFF" />
          </svg>
          <b>Rosebank Primary</b>
        </button>
        <button className="logo" aria-pressed={choice===3} onClick={()=>picker.current?.click()}>Try yours</button><input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseFile}/>{error && <span role="alert">{error}</span>}
      </div>
    </div>
    <div>
      <div data-panel="c0" hidden={choice !== 0}>
        <div className="lap"><div className="lapin">
            <div className="lapside">
              <span className="laplogo"><img src="/excellence/academixy-icon-192.png" alt="" width="38" height="38" /></span>
              <span className="on" style={{"background": "#1FB75E"}} />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="lapmain">
              <div className="lapban" style={{"background": "#DDF4E6"}}>
                <span><b>Good morning, Riley</b><small>Academixy</small><span className="lapbtn" style={{"background": "#1FB75E", "color": "#06210F"}}>Open class</span></span>
                <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" width={1024} height={768} loading="lazy" decoding="async" /></picture>
              </div>
              <div className="lapcards">
                <span><i style={{"background": "#DDF4E6", "color": "#126D38"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>Maths</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "82%", "background": "#1FB75E"}} /></span></span>
                <span><i style={{"background": "#DDF4E6", "color": "#126D38"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>English</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "88%", "background": "#1FB75E"}} /></span></span>
                <span><i style={{"background": "#DDF4E6", "color": "#126D38"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>History</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "64%", "background": "#1FB75E"}} /></span></span>
              </div>
            </div>
          </div></div>
        <div className="lapbase" />
      </div>
      <div data-panel="c1" hidden={choice !== 1}>
        <div className="lap"><div className="lapin">
            <div className="lapside">
              <span className="laplogo"><svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
                  <path d="M8 6h48v26c0 16-14 24-24 28C22 56 8 48 8 32z" fill="#17407A" />
                  <path d="M32 16v30M20 28h24" stroke="#E4A830" strokeWidth="6" />
                </svg></span>
              <span className="on" style={{"background": "#17407A"}} />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="lapmain">
              <div className="lapban" style={{"background": "#DDE7F5"}}>
                <span><b>Good morning, Riley</b><small>Kingsway High</small><span className="lapbtn" style={{"background": "#17407A", "color": "#FFFFFF"}}>Open class</span></span>
                <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" width={1024} height={768} loading="lazy" decoding="async" /></picture>
              </div>
              <div className="lapcards">
                <span><i style={{"background": "#DDE7F5", "color": "#17407A"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>Maths</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "82%", "background": "#17407A"}} /></span></span>
                <span><i style={{"background": "#DDE7F5", "color": "#17407A"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>English</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "88%", "background": "#17407A"}} /></span></span>
                <span><i style={{"background": "#DDE7F5", "color": "#17407A"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>History</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "64%", "background": "#17407A"}} /></span></span>
              </div>
            </div>
          </div></div>
        <div className="lapbase" />
      </div>
      <div data-panel="c2" hidden={choice !== 2}>
        <div className="lap"><div className="lapin">
            <div className="lapside">
              <span className="laplogo"><svg viewBox="0 0 64 64" width="38" height="38" aria-hidden="true">
                  <circle cx="32" cy="32" r="27" fill="#9E2140" />
                  <path d="M18 40V24l14 8 14-8v16l-14 8z" fill="#FFFFFF" />
                </svg></span>
              <span className="on" style={{"background": "#9E2140"}} />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="lapmain">
              <div className="lapban" style={{"background": "#F6DEE4"}}>
                <span><b>Good morning, Riley</b><small>Rosebank Primary</small><span className="lapbtn" style={{"background": "#9E2140", "color": "#FFFFFF"}}>Open class</span></span>
                <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" width={1024} height={768} loading="lazy" decoding="async" /></picture>
              </div>
              <div className="lapcards">
                <span><i style={{"background": "#F6DEE4", "color": "#9E2140"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>Maths</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "82%", "background": "#9E2140"}} /></span></span>
                <span><i style={{"background": "#F6DEE4", "color": "#9E2140"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>English</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "88%", "background": "#9E2140"}} /></span></span>
                <span><i style={{"background": "#F6DEE4", "color": "#9E2140"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>History</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "64%", "background": "#9E2140"}} /></span></span>
              </div>
            </div>
          </div></div>
        <div className="lapbase" />
      </div>{logo && (<div data-panel="c3" hidden={choice !== 3}>
        <div className="lap"><div className="lapin">
            <div className="lapside">
              <span className="laplogo"><img alt="Your logo" src={logo} width="38" height="38" /></span>
              <span className="on" style={{"background": accent}} />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="lapmain">
              <div className="lapban" style={{"background": "color-mix(in srgb, "+accent+" 15%,white)"}}>
                <span><b>Good morning, Riley</b><small>Your school</small><span className="lapbtn" style={{"background": accent, "color": "white"}}>Open class</span></span>
                <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="" width={1024} height={768} loading="lazy" decoding="async" /></picture>
              </div>
              <div className="lapcards">
                <span><i style={{"background": "color-mix(in srgb, "+accent+" 15%,white)", "color": "#126D38"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 20V10M10 20V4M16 20v-8M21 20H3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>Maths</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "82%", "background": accent}} /></span></span>
                <span><i style={{"background": "color-mix(in srgb, "+accent+" 15%,white)", "color": "#126D38"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>English</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "88%", "background": accent}} /></span></span>
                <span><i style={{"background": "color-mix(in srgb, "+accent+" 15%,white)", "color": "#126D38"}}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></i><b>History</b><span className="bar" style={{"height": "8px"}}><span style={{"width": "64%", "background": accent}} /></span></span>
              </div>
            </div>
          </div></div>
        <div className="lapbase" />
      </div>)}
    </div>
  </section>)
}

function Pricing(){
  const [choice,select]=useState(0)
  const [size,setSize]=useState(450)
  const plan=size<=300?0:size<=1000?1:2
  return (<section className="sec tint" id="pricing">
    <div className="intro">
      <h2>Choose Your Path to <em>Excellence</em></h2>
      <p>How big is your school? Move the slider and we point to the plan that fits.</p>
    </div>
    <div className="pricebar">
      <label className="size">
        <span><span data-text="nt">{size >= 1500 ? "More than 1,500 students" : "About " + size.toLocaleString("en-US") + " students"}</span></span>
        <input type="range" min="50" max="1500" step="50" id="size" aria-label="Number of students in your school" value={size} onChange={e => setSize(e.target.valueAsNumber)} />
      </label>
      <div className="bill">
        <button type="button" className="seg" data-pick="y:0" aria-pressed={choice === 0} onClick={() => select(0)}>Pay monthly</button>
        <button type="button" className="seg" data-pick="y:1" aria-pressed={choice === 1} onClick={() => select(1)}>Pay yearly, save 10%</button>
      </div>
    </div>
    <div className="plans" id="plans">
      <article className="plan" data-key="q0" data-on={plan === 0}>
        <div className="fits">Fits your school</div>
        <div className="ph">
          <span><h3>Essential</h3><p className="who">Up to 300 students</p></span>
          <svg viewBox="520 10 540 390" aria-hidden="true" className="schools">
            <polygon points="562.1,129.0 650.4,180.0 650.4,246.0 562.1,195.0" fill="#ede5d8" />
            <polygon points="728.3,135.0 650.4,180.0 650.4,246.0 728.3,201.0" fill="#ccc5ba" />
            <polygon points="640.0,84.0 728.3,135.0 650.4,180.0 562.1,129.0" fill="#fff8ec" />
            <polygon points="572.5,156.0 588.0,165.0 588.0,186.0 572.5,177.0" fill="#8FD0F5" />
            <polygon points="598.4,171.0 614.0,180.0 614.0,201.0 598.4,192.0" fill="#8FD0F5" />
            <polygon points="624.4,186.0 640.0,195.0 640.0,216.0 624.4,207.0" fill="#8FD0F5" />
            <polygon points="593.2,60.0 697.2,120.0 743.9,135.0 640.0,75.0" fill="#3ac071" />
            <polygon points="593.2,60.0 697.2,120.0 650.4,189.0 546.5,129.0" fill="#1FB75E" />
            <polygon points="697.2,120.0 650.4,189.0 743.9,135.0" fill="#188f49" />
          </svg>
        </div>
        <div data-panel="y0" hidden={choice !== 0}><p className="amt"><b>R499</b>/month</p></div>
        <div data-panel="y1" hidden={choice !== 1}><p className="amt"><b>R4,491</b>/year</p></div>
        <p className="desc">Perfect for smaller schools starting their digital transformation journey.</p>
        <ul>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Student &amp; parent management</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Basic attendance tracking</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Simple gradebook</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Student and staff records</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>School co-branding</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Basic reports</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Mobile app access</li>
          <li className="no"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14" fill="none" stroke="#8A968F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Advanced timetabling</li>
          <li className="no"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14" fill="none" stroke="#8A968F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Library and transport</li>
          <li className="no"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14" fill="none" stroke="#8A968F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Custom reports</li>
        </ul>
        <a className="btn" href="/register">Start Trial</a>
      </article>
      <article className="plan" data-key="q1" data-on={plan === 1}>
        <div className="fits">Fits your school</div>
        <div className="ph">
          <span><h3>Prestige</h3><p className="who">Up to 1,000 students</p></span>
          <svg viewBox="520 10 540 390" aria-hidden="true" className="schools">
            <polygon points="562.1,129.0 650.4,180.0 650.4,246.0 562.1,195.0" fill="#ede5d8" />
            <polygon points="728.3,135.0 650.4,180.0 650.4,246.0 728.3,201.0" fill="#ccc5ba" />
            <polygon points="640.0,84.0 728.3,135.0 650.4,180.0 562.1,129.0" fill="#fff8ec" />
            <polygon points="572.5,156.0 588.0,165.0 588.0,186.0 572.5,177.0" fill="#8FD0F5" />
            <polygon points="598.4,171.0 614.0,180.0 614.0,201.0 598.4,192.0" fill="#8FD0F5" />
            <polygon points="624.4,186.0 640.0,195.0 640.0,216.0 624.4,207.0" fill="#8FD0F5" />
            <polygon points="593.2,60.0 697.2,120.0 743.9,135.0 640.0,75.0" fill="#3ac071" />
            <polygon points="593.2,60.0 697.2,120.0 650.4,189.0 546.5,129.0" fill="#1FB75E" />
            <polygon points="697.2,120.0 650.4,189.0 743.9,135.0" fill="#188f49" />
            <polygon points="671.2,192.0 759.5,243.0 759.5,309.0 671.2,258.0" fill="#ede5d8" />
            <polygon points="837.4,198.0 759.5,243.0 759.5,309.0 837.4,264.0" fill="#ccc5ba" />
            <polygon points="749.1,147.0 837.4,198.0 759.5,243.0 671.2,192.0" fill="#fff8ec" />
            <polygon points="681.6,219.0 697.2,228.0 697.2,249.0 681.6,240.0" fill="#8FD0F5" />
            <polygon points="707.5,234.0 723.1,243.0 723.1,264.0 707.5,255.0" fill="#8FD0F5" />
            <polygon points="733.5,249.0 749.1,258.0 749.1,279.0 733.5,270.0" fill="#8FD0F5" />
            <polygon points="702.4,123.0 806.3,183.0 853.0,198.0 749.1,138.0" fill="#e7b249" />
            <polygon points="702.4,123.0 806.3,183.0 759.5,252.0 655.6,192.0" fill="#E4A830" />
            <polygon points="806.3,183.0 759.5,252.0 853.0,198.0" fill="#b28325" />
          </svg>
        </div>
        <div data-panel="y0" hidden={choice !== 0}><p className="amt"><b>R999</b>/month</p></div>
        <div data-panel="y1" hidden={choice !== 1}><p className="amt"><b>R10,791</b>/year</p></div>
        <p className="desc">Comprehensive solution for growing private schools seeking excellence.</p>
        <ul>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Everything in Essential</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Advanced timetabling</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Library management</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Transport tracking</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Custom report builder</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Analytics dashboard</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Multi-user roles</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Priority support</li>
          <li className="no"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 12h14" fill="none" stroke="#8A968F" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Multi-campus support</li>
        </ul>
        <a className="btn" href="/register">Start Trial</a>
      </article>
      <article className="plan" data-key="q2" data-on={plan === 2}>
        <div className="fits">Fits your school</div>
        <div className="ph">
          <span><h3>Legacy</h3><p className="who">Unlimited students</p></span>
          <svg viewBox="520 10 540 390" aria-hidden="true" className="schools">
            <polygon points="562.1,129.0 650.4,180.0 650.4,246.0 562.1,195.0" fill="#ede5d8" />
            <polygon points="728.3,135.0 650.4,180.0 650.4,246.0 728.3,201.0" fill="#ccc5ba" />
            <polygon points="640.0,84.0 728.3,135.0 650.4,180.0 562.1,129.0" fill="#fff8ec" />
            <polygon points="572.5,156.0 588.0,165.0 588.0,186.0 572.5,177.0" fill="#8FD0F5" />
            <polygon points="598.4,171.0 614.0,180.0 614.0,201.0 598.4,192.0" fill="#8FD0F5" />
            <polygon points="624.4,186.0 640.0,195.0 640.0,216.0 624.4,207.0" fill="#8FD0F5" />
            <polygon points="593.2,60.0 697.2,120.0 743.9,135.0 640.0,75.0" fill="#3ac071" />
            <polygon points="593.2,60.0 697.2,120.0 650.4,189.0 546.5,129.0" fill="#1FB75E" />
            <polygon points="697.2,120.0 650.4,189.0 743.9,135.0" fill="#188f49" />
            <polygon points="671.2,192.0 759.5,243.0 759.5,309.0 671.2,258.0" fill="#ede5d8" />
            <polygon points="837.4,198.0 759.5,243.0 759.5,309.0 837.4,264.0" fill="#ccc5ba" />
            <polygon points="749.1,147.0 837.4,198.0 759.5,243.0 671.2,192.0" fill="#fff8ec" />
            <polygon points="681.6,219.0 697.2,228.0 697.2,249.0 681.6,240.0" fill="#8FD0F5" />
            <polygon points="707.5,234.0 723.1,243.0 723.1,264.0 707.5,255.0" fill="#8FD0F5" />
            <polygon points="733.5,249.0 749.1,258.0 749.1,279.0 733.5,270.0" fill="#8FD0F5" />
            <polygon points="702.4,123.0 806.3,183.0 853.0,198.0 749.1,138.0" fill="#e7b249" />
            <polygon points="702.4,123.0 806.3,183.0 759.5,252.0 655.6,192.0" fill="#E4A830" />
            <polygon points="806.3,183.0 759.5,252.0 853.0,198.0" fill="#b28325" />
            <polygon points="780.3,255.0 868.6,306.0 868.6,372.0 780.3,321.0" fill="#ede5d8" />
            <polygon points="946.6,261.0 868.6,306.0 868.6,372.0 946.6,327.0" fill="#ccc5ba" />
            <polygon points="858.2,210.0 946.6,261.0 868.6,306.0 780.3,255.0" fill="#fff8ec" />
            <polygon points="790.7,282.0 806.3,291.0 806.3,312.0 790.7,303.0" fill="#8FD0F5" />
            <polygon points="816.7,297.0 832.3,306.0 832.3,327.0 816.7,318.0" fill="#8FD0F5" />
            <polygon points="842.6,312.0 858.2,321.0 858.2,342.0 842.6,333.0" fill="#8FD0F5" />
            <polygon points="811.5,186.0 915.4,246.0 962.2,261.0 858.2,201.0" fill="#559ccb" />
            <polygon points="811.5,186.0 915.4,246.0 868.6,315.0 764.7,255.0" fill="#3E8FC4" />
            <polygon points="915.4,246.0 868.6,315.0 962.2,261.0" fill="#307099" />
          </svg>
        </div>
        <div data-panel="y0" hidden={choice !== 0}><p className="amt"><b>R799</b>/month per school</p></div>
        <div data-panel="y1" hidden={choice !== 1}><p className="amt"><b>R7,191</b>/year per school</p></div>
        <p className="desc">For boarding schools and multi-campus institutions. Price scales with number of schools.</p>
        <ul>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Everything in Prestige</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Multi-school analytics</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Multi-campus support</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Health &amp; clinic module</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Alumni management</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Dedicated account manager</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>24/7 phone support</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Custom integrations</li>
          <li><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 12l5 5L20 6" fill="none" stroke="#126D38" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>On-site training</li>
        </ul>
        <a className="btn" href="/register">Start Trial</a>
      </article>
    </div>
    <p className="fine">First month free. Free setup and data migration on every plan. Prices exclude VAT. Finance, payroll and predictive analytics are planned for a later release.</p>
  </section>)
}

function About(){

  return (<section className="about" id="about">
    <picture><source type="image/webp" srcSet="/excellence/teacher-student-480.webp 480w, /excellence/teacher-student-840.webp 840w, /excellence/teacher-student-1024.webp 1024w" sizes="(max-width:1100px) 100vw, 54vw" /><img src="/excellence/teacher-student.jpg" alt="Teacher helping a young learner write" width={1024} height={768} loading="lazy" decoding="async" /></picture>
    <div>
      <h2>South Africa's Most <em>Advanced</em> School Platform</h2>
      <p>Academixy was born from a simple observation: South African schools deserve better. While other systems force schools to adapt to generic software, we built a platform that adapts to how schools actually operate.</p>
      <p>From SASAMS to CAPS curriculum alignment to multi-campus management, every feature is designed with South African schools in mind.</p>
      <ul>
        <li>
          <span className="ibx" style={{"width": "44px", "height": "44px"}}><svg viewBox="0 0 24 24" width="22.0" height="22.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <span><b>Built around POPIA</b>Designed with South African data protection law in mind.</span>
        </li>
        <li>
          <span className="ibx" style={{"width": "44px", "height": "44px"}}><svg viewBox="0 0 24 24" width="22.0" height="22.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <span><b>Built for Excellence</b>Designed for private and boarding schools that expect the best.</span>
        </li>
        <li>
          <span className="ibx" style={{"width": "44px", "height": "44px"}}><svg viewBox="0 0 24 24" width="22.0" height="22.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12zM12 11.500v.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <span><b>Local Expertise</b>Developed by South Africans, for South African schools.</span>
        </li>
        <li>
          <span className="ibx" style={{"width": "44px", "height": "44px"}}><svg viewBox="0 0 24 24" width="22.0" height="22.0" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 13a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM2 20c0-4 3-6 6-6s6 2 6 6M15 20c0-2 1-4 3-4s4 1 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
          <span><b>Community Driven</b>Shaped by school administrators, teachers and parents.</span>
        </li>
      </ul>
    </div>
  </section>)
}

function Contact(){
  const [chat,setChat]=useState(false)
  return (<section className="contact" id="contact">
    <div>
      <h2>Ready to Transform Your School?</h2>
      <p>Tell us about your school. We will show you your own campus, with your logo on it.</p>
      <ul>
        <li>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span><small>Email</small><b><a href="mailto:hello@academixy.com">hello@academixy.com</a></b></span>
        </li>
        <li>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 21 3 14 3 5c0-1 1-2 2-2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span><small>Phone</small><b><a href="tel:+27799282775">079 928 2775</a></b></span>
        </li>
        <li>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12zM12 11.500v.01" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span><small>Office</small><b>Cape Town, South Africa</b></span>
        </li>
      </ul>
      <button className="btn btn-o" onClick={() => setChat(!chat)} aria-expanded={chat}><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" style={{"flex": "none", "display": "block"}}><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Start Live Chat</button>{chat && <VisitorChat />}
    </div>
    <form onSubmit={prepareEmail}>
      <h3>Start your free month</h3>
      <div className="pair">
        <label>Your Name<input type="text" placeholder="Your full name" required name="name" maxLength={100} /></label>
        <label>Email Address<input type="email" placeholder="you@school.co.za" required name="email" maxLength={100} /></label>
      </div>
      <label>School Name<input type="text" placeholder="Your school" required name="school" maxLength={100} /></label>
      <label>Message<textarea rows={4} placeholder="Tell us about your school" required name="message" maxLength={900} /></label>
      <small>Opens your email app. Review the draft and send it from there.</small><button type="submit" className="btn btn-p">Send Message</button>
    </form>
  </section>)
}

function Footer(){

  return (<footer>
    <div className="fcols">
      <div className="fb">
        <img src="/excellence/academixy-logo.png" alt="Academixy" width={332} height={204} />
        <p>Empowering educators, engaging parents, and inspiring students.</p>
      </div>
      <div>
        <b>Product</b>
        <a href="#features">Features</a>
        <a href="#pricing">Pricing</a>
        <a href="/integrations">Integrations</a>
        <a href="/changelog">Changelog</a>
      </div>
      <div>
        <b>Company</b>
        <a href="#about">About Us</a>
        <a href="/careers">Careers</a>
      </div>
      <div>
        <b>Resources</b>
        <a href="/documentation">Documentation</a>
        <a href="/help-center">Support</a>
        <a href="/status">Status</a>
      </div>
      <div>
        <b>Legal</b>
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
        <a href="/popia">POPIA</a>
        <a href="/cookies">Cookie Policy</a>
      </div>
    </div>
    <div className="fend">
      <span>© 2026 Academixy. All rights reserved.</span>
      <span>Made in South Africa by IEOSUIA</span>
    </div>
  </footer>)
}
