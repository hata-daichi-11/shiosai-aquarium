export { $, $$,icon,button,ib,esc,toolset }

const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
const esc=s=>String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const art={
 pool:'M3 17q2 2 4 0t4 0 4 0 5 0M3 21q2 2 4 0t4 0 4 0 5 0M6 14V5a2 2 0 0 1 4 0M15 14V5a2 2 0 0 1 4 0M6 8h9m-9 4h9',
 plant:'M4 7a5 3 0 0 1 10 0v11a5 3 0 0 1-10 0zM4 7a5 3 0 0 0 10 0M4 15a5 3 0 0 0 10 0M14 11h4V5h3M9 4V2M1 11h3',
 pipe:'M3 4v6h6V4M3 7h6M5 10v5a4 4 0 0 0 4 4h6v2h6v-9h-6v2H11v-4h-2M18 12v9',
 hall:'M2 21h20M4 21V7l8-4 8 4v14M7 11h10v10M4 7h16M10 16h4',
 stand:'M2 21h20V5h-6v5h-5v5H6v3H2ZM3 6v6h4',
 couple:'M3 15q0-11 9-11t9 11M3 15h18v3H3ZM5 18v3M19 18v3M12 4v11M7 6l3 9M17 6l-3 9',
 photo:'M3 3h18v18H3ZM12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M6 21l2-3h8l2 3',
 gacha:'M6 3h12v8H6ZM4 11h16v10H4ZM9 6a1 1 0 1 0 0 .1M14 7a1 1 0 1 0 0 .1M12 16m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 19h2',
 select:'M5 3l15 9-7 1-3 7Z M13 13l6 7',
 floor:'M3 9l9-5 9 5-9 5Z M3 13l9 5 9-5M3 17l9 5 9-5',
 wall:'M3 6l14-3 4 2v15l-4 1-14-3z M17 3v18M3 12h14M10 5v7M7 12v7M13 12v8',
 door:'M3 21h18M5 21V3h14v18M6 4l9 3v14M12 13v1',
 tank:'M2 7l11-4 9 4-11 4zM2 7v11l9 4 11-4V7M11 11v11M5 10v5M19 10v3',
 bench:'M4 12V5q0-1 1-1h14q1 0 1 1v7M4 8h16M2 13h20v4H2ZM5 17v4M19 17v4',
 erase:'M3 13l10-10q1-1 2 0l6 6q1 1 0 2L11 21H9l-6-6q-1-1 0-2ZM7 9l8 8M10 21h12',
 plan:'M4 4h16v16H4z M4 11h6V4M15 4v7h5M4 15h6v5',
 walk:'M10 4a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4 13l2-4 5-2 5 5h4M12 8l-2 6 5 3 1 5M10 14l-2 5-4 2',
 undo:'M9 5l-6 6 6 6M3 11h12a6 6 0 0 1 6 6v2',
 redo:'M15 5l6 6-6 6M21 11H9a6 6 0 0 0-6 6v2',
 save:'M5 3h12l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
 menu:'M4 6h16M4 12h16M4 18h16',
 target:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M10 12h4m-2-2v4',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.6 2.6q-1.6.7-1.6 2.4M12 18v.15',
 layout:'M3 3h18v18H3z M9 3v10H3m13-10v8h5M9 21v-4m5-2h7',
 path:'M5 20a3 3 0 1 1 .1 0M19 9a3 3 0 1 1 .1 0M8 17h9a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9',
 x:'M6 6l12 12M18 6L6 18',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 rotation:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
 rotate:'M4 10V4h6M4 4l5 5M10 19h10V9h-5M14 19V9h-4v10M4 14v5h2',
 cube:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
 tree:'M12 21V11M6 16Q-1 12 6 8Q7 2 12 2Q18 2 18 8Q25 13 17 16ZM8 22h8',
 copy:'M8 8h13v13H8zM4 16H3V3h13v2',
 sign:'M10 21V3M4 4h13l4 3-4 3H4zM6 21h9',
 counter:'M2 10h20v4H2zM4 14v7h16v-7M9 10V7a3 3 0 0 1 6 0v3M7 18h3',
 home:'M3 10l9-8 9 8v11H3zM10 21v-8h4v8',
 check:'M4 13l5 5L20 6',settings:'M3 6h5m5 0h8M3 18h11m5 0h2M3 12h9m5 0h4M8 4h5v4H8ZM12 10h5v4h-5ZM14 16h5v4h-5Z',
 download:'M12 3v12l-5-5m5 5 5-5M3 16v5h18v-5',upload:'M12 15V3L7 8m5-5 5 5M3 16v5h18v-5',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 focus:'M3 9V3h6M15 3h6v6M3 15v6h6M21 15v6h-6',
 move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 fly:'M2 12l20-9-7 18-4-7zM11 14l5-5',
 pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
}
const icon=(a,s=21)=>`<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${art[a==='tech'?'pipe':a]||art.cube}"/></svg>`
const ib=(a,i,label,c='',d=false)=>`<button class="ib ${c}" aria-label="${label}" title="${label}" data-do="${a}" ${d?'disabled':''}>${icon(i)}</button>`
const button=(a,n,i='',c='',d=false)=>`<button class="btn ${c}" data-do="${a}" ${d?'disabled':''}>${i?icon(i,18):''}${n}</button>`
const toolset=[['select','選択'],['floor','床'],['wall','壁'],['door','出入口'],['tank','水槽'],['pool','プール'],['tech','水処理'],['bench','設備'],['erase','消去']]
