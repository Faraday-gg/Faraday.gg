// Tablero de Traza la tendencia: la gráfica, el trazo con ratón, dedo o teclado, el editor de valores y la gráfica del
// resultado. Lo usan la partida individual (tendencias.js) y el duelo (duel-games.js), para que el juego sea el mismo en
// los dos sitios. No habla con el servidor ni guarda nada: quien lo usa le pasa la gráfica y recoge el trazo.
//
// TrendsBoard.create({element, locked, onPointer}) devuelve un tablero:
//   element(selector) → busca dentro de la pantalla donde está pintado el tablero
//   locked()          → true mientras no se puede tocar el trazo (enviando o con el tiempo agotado)
//   onPointer(event)  → se llama al dibujar (la partida individual hace que el avatar mire el puntero)
//   onChange()        → el trazo ha cambiado y el dedo está levantado (la partida individual lo guarda)
(()=>{
  const t=window.I18n?.de('tendencias-tablero')??((s,...v)=>typeof s==='string'?s:String.raw({raw:s},...v));
  const samplesPerPeriod=10;
  const number=new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits:4,useGrouping:'always'});
  const fmt=value=>number.format(value);
  // Un valor de la serie, solo para leerlo: tres cifras significativas, sin redondear nunca las unidades (1.022, no 1.020)
  // ni enseñar menos decimales que los que trae la propia serie. El trazo que se guarda y se envía no pasa por aquí.
  const digits=Array.from({length:5},(_,maximumFractionDigits)=>new Intl.NumberFormat(window.I18n?.locale||'es-ES',{maximumFractionDigits,useGrouping:'always'}));
  const decimalsOf=value=>(String(value).split('.')[1]||'').length;
  function fmtValue(q,value){
    const own=Math.max(0,...[...(q.history||[]),...(q.actual||[])].map(decimalsOf));
    const significant=value?Math.max(0,2-Math.floor(Math.log10(Math.abs(value)))):0;
    return digits[Math.min(q.precision??4,4,Math.max(own,significant))].format(value);
  }
  const text=value=>escapeHtml(String(value));
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const shortDate=new Intl.DateTimeFormat(window.I18n?.locale||'es',{month:'short',year:'2-digit',timeZone:'UTC'});
  const longDate=new Intl.DateTimeFormat(window.I18n?.locale||'es',{month:'long',year:'numeric',timeZone:'UTC'});
  function dateLabel(q,period,short=false){
    if(q.labels){
      const label=q.labels[period-q.start];
      if(q.period==='season'&&short)return String(label).length>3?String(label).slice(0,3)+'.':String(label); // En inglés, «May» ya está entero.
      if(q.period==='biennium'&&!short)return `${label-1}–${label}`;
      return String(label);
    }
    if(q.period!=='month')return String(period);
    const date=new Date(Date.UTC(Math.floor(period/12),period%12,1));
    return (short?shortDate:longDate).format(date);
  }
  // «67,08 % de la población» en español; en inglés, el % va pegado a la cifra.
  const conUnidad=(value,unit)=>window.I18n?.idioma==='en'&&unit.startsWith('%')?value+unit:`${value} ${unit}`;
  const unitOfTime=q=>({month:t('mes'),season:t('mes'),edition:t('edición'),biennium:t('bienio')})[q.period]||t('año');
  const timeLabel=q=>({month:t('Mes'),season:t('Mes'),edition:t('Edición'),biennium:t('Bienio')})[q.period]||t('Año');
  const missing=(q,count)=>{
    if(q.period==='month'||q.period==='season')return count===1?t('Falta 1 mes'):t`Faltan ${count} meses`;
    if(q.period==='edition')return count===1?t('Falta 1 edición'):t`Faltan ${count} ediciones`;
    if(q.period==='biennium')return count===1?t('Falta 1 bienio'):t`Faltan ${count} bienios`;
    return count===1?t('Falta 1 año'):t`Faltan ${count} años`;
  };
  const times=q=>({month:t('meses trazados'),season:t('meses trazados'),edition:t('ediciones trazadas'),biennium:t('bienios trazados')})[q.period]||t('años trazados');

  // compact() → true para la gráfica estrecha (la del móvil); por defecto, según el ancho de la pantalla.
  function create({element,locked=()=>false,onPointer=()=>{},onChange=()=>{},compact=()=>matchMedia('(max-width: 560px)').matches}){
    let box,chart,draft,trace,stroke,coordinateIndex;

    function x(q,index){
      const cut=box.left+(box.right-box.left)*box.split;
      if(index<=q.cut)return box.left+(cut-box.left)*index/q.cut;
      return cut+(box.right-cut)*(index-q.cut)/(q.end-q.start-q.cut);
    }
    const y=(q,value)=>box.bottom-(value-q.min)/(q.max-q.min)*(box.bottom-box.top);
    const points=(q,values,offset=0)=>values.map((value,index)=>`${x(q,index+offset)},${y(q,value)}`).join(' ');
    const line=(q,values)=>points(q,[q.history.at(-1),...values],q.cut);
    const tracePath=(q,samples)=>samples.map((value,i)=>value===null?'':`${i===0||samples[i-1]===null?'M':'L'}${x(q,q.cut+i/samplesPerPeriod)} ${y(q,value)}`).join(' ');
    function resultLines(q,result,ownTrace){
      const actual=line(q,result.actual);
      const own=ownTrace?tracePath(q,ownTrace):line(q,result.guess);
      // Sin trazo (se agotó el tiempo): solo se enseña el dato real.
      const guess=classes=>result.blank?'':ownTrace?`<path class="${classes}" d="${own}"/>`:
        `<polyline class="${classes}" points="${own}"/>`;
      return `<g clip-path="url(#trends-clip-real)">
        <polyline class="trends-result-halo" points="${actual}"/>
        <polyline class="trends-actual" points="${actual}"/>
      </g>
      ${guess('trends-result-halo')}${guess(ownTrace?'trends-guess trends-drawn':'trends-guess')}`;
    }

    // others: trazos de otros jugadores {traces, simulated, name}; name cambia la etiqueta del grupo (en el duelo, «Rival»).
    function labelEnds(graph,result,showActual,community){
      const compact=box.width===360;
      const labels=result.blank?[]:[{kind:'own',name:t('Tu trazo'),value:result.guess.at(-1)}];
      if(showActual)labels.push({kind:'actual',name:t('Dato real'),value:result.actual.at(-1)});
      if(community?.traces.length){
        // Ancla la etiqueta del grupo a un trazo existente en el centro de sus extremos.
        const ends=community.traces.map(trace=>trace.at(-1)).sort((a,b)=>a-b);
        const name=community.name||(community.simulated?(window.FaradayApp?(compact?t('De ejemplo'):t('Trazos de ejemplo')):compact?t('Simulados'):t('Trazos simulados')):(compact?t('Otros'):t('Otros jugadores')));
        labels.push({kind:'peers',name,value:ends[Math.floor(ends.length/2)]});
      }
      const endpoints=labels.map(label=>({...label,end:y(result,label.value)})).sort((a,b)=>a.end-b.end);
      const gap=compact?17:25;
      let nextY=box.top;
      endpoints.forEach((label,i)=>{
        const maxY=box.bottom-gap*(endpoints.length-i-1);
        label.at=clamp(label.end,nextY,maxY);
        nextY=label.at+gap;
      });
      graph.querySelector('.trends-end-labels').innerHTML=endpoints.map(({kind,name,end,at})=>
        `<g class="trends-end-label trends-end-${kind}">
          <path d="M${box.right} ${end}L${box.right+8} ${at}"/>
          <text x="${box.right+11}" y="${at}" dominant-baseline="central">${text(name)}</text>
        </g>`).join('');
    }

    function drawingGuides(q,marker){
      const middle=(marker+box.right)/2;
      const compact=box.width===360;
      const width=compact?154:232;
      const height=compact?34:46;
      return `<path class="trends-drawn"/>
        <g class="trends-draw-hint" aria-hidden="true">
          <circle class="trends-start-ring" cx="${marker}" cy="${y(q,q.history.at(-1))}" r="13"/>
          <g transform="translate(${middle} ${(box.top+box.bottom)/2})">
            <rect class="trends-hint-panel" x="${-width/2}" y="${-height/2}" width="${width}" height="${height}" rx="${height/2}"/>
            <text class="trends-hint-text" x="${compact?-14:-8}" text-anchor="middle" dominant-baseline="central">${t('Dibuja el resto')}</text>
            <path class="trends-hint-arrow" d="M${width/2-(compact?27:35)} 0h12m-5-5 5 5-5 5"/>
          </g>
        </g>
        <g class="trends-crosshair" visibility="hidden" aria-hidden="true">
          <path class="trends-projection"/>
          <circle class="trends-cursor" r="4"/>
        </g>`;
    }

    // Lo que se ve de la curva, contado para quien no la ve: cómo empieza, su máximo y el último dato.
    function known(q){
      const at=index=>t`${fmtValue(q,q.history[index])} en ${dateLabel(q,q.start+index)}`,top=q.history.indexOf(Math.max(...q.history));
      return t`Gráfica hasta ${dateLabel(q,q.start+q.cut)}: empieza en ${at(0)}, su máximo es ${at(top)} y el último dato conocido es ${at(q.history.length-1)}. El tramo sombreado es el que debes completar.`;
    }

    // peers: trazos de otros jugadores que se pintan ya en el resultado (en el duelo, los de los rivales).
    function plot(q,result,ownTrace,peers=[]){
      // Se pinta el trazo que puntúa: si el guardado es otro (la gráfica ya se jugó en otro dispositivo), el de aquí no vale.
      const near=.5*10**-(q.precision??4)+1e-9;
      if(ownTrace&&result&&!result.guess?.every((value,i)=>Math.abs(ownTrace[(i+1)*samplesPerPeriod]-value)<=near))ownTrace=undefined;
      // Mientras se dibuja, la gráfica llega casi al borde; el sitio de las etiquetas finales solo se reserva en el resultado.
      const narrow=compact();
      box=narrow
        ?{width:360,height:334,left:52,right:result?290:344,top:34,bottom:300,split:.32}
        :{width:880,height:442,left:77,right:result?746:846,top:36,bottom:398,split:.37};
      box.drawn=narrow?344:846;
      const marker=x(q,q.cut),cutYear=q.start+q.cut;
      const years=[q.start,cutYear,cutYear+Math.round((q.end-cutYear)/2),q.end];
      const tick=q.tick;
      const first=Math.ceil(q.min/tick-1e-9),last=Math.floor(q.max/tick+1e-9);
      const minorTicks=Array.from({length:Math.max(0,last-first)},(_,i)=>{
        const at=y(q,(first+i+.5)*tick);
        return `<line class="trends-guide" x1="${box.left}" x2="${box.right}" y1="${at}" y2="${at}"/>`;
      }).join('');
      const ticks=Array.from({length:last-first+1},(_,i)=>{
        const value=Number(((first+i)*tick).toFixed(q.precision));
        const at=y(q,value);
        return `<line class="trends-grid" x1="${box.left}" x2="${box.right}" y1="${at}" y2="${at}"/><text x="${box.left-8}" y="${at+5}" text-anchor="end">${fmt(value)}</text>`;
      }).join('');
      const dates=years.map((year,i)=>`<text class="trends-date-tick" x="${x(q,year-q.start)}" y="${box.bottom+22}" text-anchor="${['start','middle','middle','end'][i]}">${text(dateLabel(q,year,true))}</text>`).join('');
      const guides=Array.from({length:q.end-cutYear},(_,i)=>{
        const at=x(q,q.cut+i+1);
        return `<line class="trends-guide" x1="${at}" x2="${at}" y1="${box.top}" y2="${box.bottom}"/>`;
      }).join('');
      const clip=kind=>`<clipPath id="trends-clip-${kind}"><rect x="${marker-4}" y="${box.top-4}" width="${box.right-marker+8}" height="${box.bottom-box.top+8}"/></clipPath>`;
      const historyLabel=q.period==='season'?(box.width===360?t('Meses'):t('Meses visibles')):t('Historial');
      return `<svg class="trends-plot${result?'':' is-drawing'}" viewBox="0 0 ${box.width} ${box.height}" role="img" aria-label="${result?t('Comparación de tu trazo con el dato real y los demás trazos'):text(known(q))}">
        <rect class="trends-zone" x="${marker}" y="${box.top}" width="${box.right-marker}" height="${box.bottom-box.top}"/>
        <text class="trends-axis-title" x="${box.left}" y="${box.top-11}">${historyLabel}</text>
        ${result?`<text class="trends-axis-title" x="${marker+10}" y="${box.top-11}">${t('Tramo revelado')}</text>`:''}
        ${result?'':'<g class="trends-period-band" visibility="hidden" aria-hidden="true"><rect/><path/></g>'}
        ${minorTicks}${ticks}${guides}<line class="trends-cut" x1="${marker}" x2="${marker}" y1="${box.top}" y2="${box.bottom}"/>${dates}
        <polyline class="trends-history" points="${points(q,q.history)}"/>
        ${result?`<defs>${clip('real')}${clip('others')}</defs>
          <g class="trends-peer-traces" clip-path="url(#trends-clip-others)" aria-hidden="true">${peers.map(values=>`<polyline points="${line(result,values)}"/>`).join('')}</g>
          ${resultLines(q,result,ownTrace)}
          <g class="trends-end-labels"></g>`:
          drawingGuides(q,marker)}
        <circle class="trends-pin" cx="${marker}" cy="${y(q,q.history.at(-1))}" r="5"/>
        ${result?'':'<circle class="trends-resume" r="7" visibility="hidden"/>'}
      </svg>`;
    }

    // Empieza una gráfica nueva con el trazo vacío.
    function start(q){
      chart=q;
      draft=Array(q.end-q.start-q.cut).fill(null);
      trace=Array(draft.length*samplesPerPeriod+1).fill(null);
      trace[0]=q.history.at(-1);
      stroke=null;
    }
    // El título, la descripción y la unidad de la gráfica, como en la partida individual.
    const heading=q=>`<h3 tabindex="-1">${text(q.title)}</h3>
      <p class="trends-detail">${text(q.detail)}</p>
      <p class="trends-unit">${text(q.unit)}</p>`;
    function chartMarkup(q){
      return `<div class="trends-chart">
        ${plot(q)}
        <output class="trends-coordinate" data-trends-coordinate aria-live="off" hidden>
          <span class="trends-coordinate-period" data-trends-period></span>
          <strong data-trends-estimate></strong>
          <small>${text(q.unit)}</small>
        </output>
      </div>`;
    }
    // Las instrucciones, el editor por periodo y los botones. reveal = el botón de revelar (en el duelo, el de enviar);
    // note = la línea final (premio de la diaria o, en el duelo, nada).
    function controlsInner(q,{seconds,reveal=`<button class="game-primary" type="button" data-trends-reveal disabled>${t('Revelar')}</button>`,note='',closing=t('al agotarse se revela el trazo que lleves')}){
      const cut=q.start+q.cut;
      const options=draft.map((_,i)=>`<option value="${i}">${text(dateLabel(q,cut+i+1))}</option>`).join('');
      return `<div class="trends-actions">
          <button class="game-secondary" type="button" data-trends-clear disabled>${t('Borrar trazo')}</button>
          ${reveal}
        </div>
        <p class="trends-caption" data-trends-count aria-live="polite"></p>
        <p class="trends-caption">${t`Arrastra desde el punto amarillo hasta ${text(dateLabel(q,q.end))}. Agarra la línea para ajustarla. Tienes ${seconds} segundos: ${closing}.`}</p>
        <details class="trends-editor"><summary>${t`Editar valores por ${unitOfTime(q)}`}</summary>
          <div class="trends-controls">
            <label>${timeLabel(q)}<select data-trends-year>${options}</select></label>
            <label>${t('Tu estimación')}<input data-trends-value type="number" min="${q.min}" max="${q.max}" step="any"></label>
            <button class="game-secondary" type="button" data-trends-set>${t('Guardar punto')}</button>
          </div>
          <p class="trends-caption">${t`Último dato conocido: ${text(dateLabel(q,cut))} · ${conUnidad(fmtValue(q,q.history.at(-1)),text(q.unit))}.`}</p>
        </details>
        ${note?`<p class="trends-caption">${note}</p>`:''}`;
    }

    function endOfTrace(){
      const gap=trace.indexOf(null);
      return gap<0?trace.length-1:gap-1;
    }

    function updateCoordinates(index){
      coordinateIndex=index;
      const svg=element('.trends-plot');
      const crosshair=element('.trends-crosshair');
      const band=element('.trends-period-band');
      const output=element('[data-trends-coordinate]');
      if(!crosshair||!band||!output)return;
      if(index===undefined){
        crosshair.setAttribute('visibility','hidden');
        band.setAttribute('visibility','hidden');
        output.hidden=true;
        return;
      }
      const value=trace[index];
      const period=clamp(Math.round(index/samplesPerPeriod),1,draft.length);
      const date=chart.start+chart.cut+period;
      const px=x(chart,chart.cut+index/samplesPerPeriod),py=y(chart,value);
      crosshair.setAttribute('visibility','visible');
      crosshair.querySelector('.trends-projection').setAttribute('d',`M${px} ${py}V${box.bottom}`);
      const cursor=crosshair.querySelector('.trends-cursor');
      cursor.setAttribute('cx',px);
      cursor.setAttribute('cy',py);
      const from=Math.max(x(chart,chart.cut),x(chart,chart.cut+period-.5));
      const to=Math.min(box.right,x(chart,chart.cut+period+.5));
      band.setAttribute('visibility','visible');
      const column=band.querySelector('rect');
      for(const [name,value] of Object.entries({x:from,y:box.top,width:to-from,height:box.bottom-box.top}))column.setAttribute(name,value);
      band.querySelector('path').setAttribute('d',`M${from} ${box.bottom-2}H${to}`);
      output.querySelector('[data-trends-period]').textContent=dateLabel(chart,date);
      output.querySelector('[data-trends-estimate]').textContent=fmtValue(chart,value);
      output.hidden=false;
      // Se coloca en píxeles de pantalla para conservar legibilidad y margen al cambiar el ancho.
      const point=new DOMPoint(px,py).matrixTransform(svg.getScreenCTM());
      const frame=output.parentElement.getBoundingClientRect();
      const width=output.offsetWidth,height=output.offsetHeight;
      const gap=stroke?.type==='touch'?30:14;
      const atX=point.x-frame.left,atY=point.y-frame.top;
      const left=atX+gap+width>frame.width-8?atX-width-gap:atX+gap;
      const top=atY-height-gap<8?atY+gap:atY-height-gap;
      output.style.left=clamp(left,8,Math.max(8,frame.width-width-8))+'px';
      output.style.top=clamp(top,8,Math.max(8,frame.height-height-8))+'px';
    }
    const refresh=()=>{if(element('.trends-crosshair'))updateCoordinates(coordinateIndex)};

    function update(index){
      const drawn=element('.trends-drawn');if(!drawn)return;
      drawn.setAttribute('d',tracePath(chart,trace));
      const hasTrace=trace.some((value,i)=>i>0&&value!==null),busy=locked();
      element('.trends-draw-hint')?.setAttribute('visibility',hasTrace?'hidden':'visible');
      if(!hasTrace||busy)updateCoordinates();
      else if(index>0)updateCoordinates(index);
      const count=draft.filter(value=>value!==null).length;
      const end=endOfTrace(), handle=element('.trends-resume');
      if(handle){
        handle.setAttribute('cx',x(chart,chart.cut+end/samplesPerPeriod));
        handle.setAttribute('cy',y(chart,trace[end]));
        handle.setAttribute('visibility',busy||end===trace.length-1?'hidden':'visible');
      }
      // Al levantar el dedo sin haber llegado al final, dice lo que falta y por dónde seguir.
      const caption=stroke||!count||count===draft.length?t`${count} de ${draft.length} ${times(chart)}`:t`${missing(chart,draft.length-count)}: sigue desde el punto amarillo`;
      const counter=element('[data-trends-count]');
      if(counter&&counter.textContent!==caption)counter.textContent=caption;
      const reveal=element('[data-trends-reveal]'),clear=element('[data-trends-clear]');
      if(reveal)reveal.disabled=busy||count!==draft.length;
      if(clear)clear.disabled=busy||!hasTrace;
    }

    const quantize=value=>Number(clamp(value,chart.min,chart.max).toFixed(chart.precision));
    function bind(){
      const svg=element('.trends-plot');
      function position(event){
        const transform=svg.getScreenCTM();
        const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
        const marker=x(chart,chart.cut), max=trace.length-1;
        const index=Math.round((p.x-marker)*max/(box.right-marker));
        return {x:p.x,y:p.y,scaleX:Math.abs(transform.a),scaleY:Math.abs(transform.d),index:clamp(index,0,max)};
      }
      function draw(point){
        const start=stroke.point;
        const max=trace.length-1;
        const progress=(point.x-stroke.startX)/(stroke.finishX-stroke.startX);
        const index=clamp(Math.round(stroke.origin+progress*(max-stroke.origin)),stroke.origin,max);
        if(index<=stroke.origin)return;
        const value=chart.max-(point.y-stroke.offsetY-box.top)*(chart.max-chart.min)/(box.bottom-box.top);
        point={index,value:quantize(value)};
        const delta=point.index-start.index;
        for(let i=Math.max(stroke.origin+1,Math.min(start.index,point.index));i<=Math.max(start.index,point.index);i++){
          const value=delta?start.value+(point.value-start.value)*(i-start.index)/delta:point.value;
          trace[i]=quantize(value);
          if(i%samplesPerPeriod===0)draft[i/samplesPerPeriod-1]=trace[i];
        }
        stroke.point=point;
      }
      function distanceTo(point,i){
        const dx=(point.x-x(chart,chart.cut+i/samplesPerPeriod))*point.scaleX;
        const dy=(point.y-y(chart,trace[i]))*point.scaleY;
        return Math.hypot(dx,dy);
      }
      function hit(point,type){
        const end=endOfTrace();
        const unfinished=end<trace.length-1;
        const radius=type==='touch'?20:end===0?17:12;
        if(unfinished&&distanceTo(point,end)<=radius)return {origin:end};
        let nearest=0,distance=type==='touch'?25:15;
        for(let i=1;i<trace.length;i++){
          if(trace[i]===null)continue;
          const gap=distanceTo(point,i);
          if(gap<distance){nearest=i;distance=gap}
        }
        return nearest?{anchor:nearest}:null;
      }

      function grab(anchor,point){
        let left=anchor,right=anchor;
        while(left>0&&trace[left-1]!==null)left--;
        while(right<trace.length-1&&trace[right+1]!==null)right++;
        return {anchor,left,right,original:trace.slice(),point};
      }

      function adjust(point){
        const {anchor,left,right,original,point:start}=stroke.edit;
        const target=clamp(anchor+point.index-start.index,Math.min(left+1,anchor),Math.max(right-1,anchor));
        const delta=(start.y-point.y)*(chart.max-chart.min)/(box.bottom-box.top);
        const radius=2*samplesPerPeriod;
        const from=Math.max(left,Math.min(target,anchor)-radius);
        const to=Math.min(right,Math.max(target,anchor)+radius);
        // Relee el trazo de inicio en cada movimiento para que volver al origen reproduzca la misma curva.
        trace=original.slice();
        for(let i=Math.max(from,1);i<=to;i++){
          const edge=i<target?from:to;
          const influence=i===target?1:1-(i-target)/(edge-target);
          const sample=edge+(anchor-edge)*influence;
          const low=Math.floor(sample),high=Math.ceil(sample);
          const value=original[low]+(original[high]-original[low])*(sample-low);
          const weight=influence*influence*(3-2*influence);
          trace[i]=quantize(value+delta*weight);
        }
        draft=draft.map((_,i)=>trace[(i+1)*samplesPerPeriod]);
        return target;
      }

      function steady(point){
        const previous=stroke.input;
        if(point.x===stroke.originInput.x&&point.y===stroke.originInput.y){stroke.input=point;stroke.steadyY=point.y;return point}
        if(previous.x===point.x&&previous.y===point.y)return {...point,y:stroke.steadyY};
        // Amortigua el temblor con una distancia corta de 3 px CSS, sin perder los giros deliberados.
        const distance=Math.hypot((point.x-previous.x)*point.scaleX,(point.y-stroke.steadyY)*point.scaleY);
        const weight=1-Math.exp(-distance/3);
        stroke.steadyY+=(point.y-stroke.steadyY)*weight;
        stroke.input=point;
        return {...point,y:stroke.steadyY};
      }

      // Soltar cerca del borde ya es haber llegado: el último tramo se completa en horizontal, como al agotarse el tiempo.
      function closeEnough(event){
        const end=endOfTrace(),gap=(box.right-x(chart,chart.cut+end/samplesPerPeriod))*position(event).scaleX;
        return !stroke.edit&&end>0&&end<trace.length-1&&gap<=(event.pointerType==='touch'?28:12);
      }

      function move(event){
        let index;
        if(stroke.edit)index=adjust(steady(position(event)));
        else{
          const events=event.getCoalescedEvents?.();
          for(const sample of events?.length?events:[event])draw(steady(position(sample)));
          index=stroke.point.index;
        }
        onPointer(event);
        update(index);
      }
      svg.addEventListener('pointerdown',event=>{
        if(locked()||stroke||!event.isPrimary||event.button!==0)return;
        const point=position(event);
        const target=hit(point,event.pointerType);
        if(!target)return;
        const {anchor,origin}=target;
        stroke=anchor?{id:event.pointerId,edit:grab(anchor,point)}:{
          id:event.pointerId,origin,point:{index:origin,value:trace[origin]},
          startX:point.x,finishX:Math.max(box.right,point.x+1),
          offsetY:point.y-y(chart,trace[origin])
        };
        stroke.input=point;
        stroke.originInput=point;
        stroke.steadyY=point.y;
        stroke.type=event.pointerType;
        svg.classList.toggle('is-editing',Boolean(anchor));
        svg.setPointerCapture(event.pointerId);
      });
      function hover(event){
        const target=hit(position(event),event.pointerType);
        svg.classList.toggle('is-editable',Boolean(target?.anchor));
        svg.classList.toggle('is-resumable',target?.origin!==undefined);
      }
      svg.addEventListener('pointermove',event=>{
        if(stroke?.id===event.pointerId)move(event);
        else if(event.pointerType!=='touch')hover(event);
      });
      svg.addEventListener('pointerup',event=>{
        if(stroke?.id!==event.pointerId)return;
        move(event);
        if(closeEnough(event)){fill();update(trace.length-1)}
        syncEditor();
      });
      svg.addEventListener('lostpointercapture',event=>{
        if(stroke?.id!==event.pointerId)return;
        stroke=null;
        svg.classList.remove('is-editing');
        if(event.pointerType!=='touch')hover(event);
        update();
        onChange();
      });
      update();
    }

    function syncEditor(){
      const year=element('[data-trends-year]'),value=element('[data-trends-value]');
      if(year&&value)value.value=draft[Number(year.value)]??'';
    }

    function storePoint(){
      if(locked())return;
      const input=element('[data-trends-value]');
      if(!Number.isFinite(input.valueAsNumber)||!input.validity.valid){
        input.setCustomValidity(Number.isFinite(input.valueAsNumber)?t('Usa un valor dentro de la escala.'):t('Escribe un valor.'));
        input.reportValidity();
        input.setCustomValidity('');
        return;
      }
      const year=element('[data-trends-year]');
      const index=Number(year.value);
      draft[index]=quantize(input.valueAsNumber);
      const position=(index+1)*samplesPerPeriod;
      trace[position]=draft[index];
      // Se une en línea recta con el punto escrito más cercano a cada lado (antes, como mucho, está el último dato conocido),
      // y los periodos de en medio quedan completados: con un solo valor, el último, ya se puede revelar sin arrastrar.
      let before=index-1;while(before>=0&&draft[before]==null)before--;
      const after=draft.findIndex((value,i)=>i>index&&value!=null);
      for(const other of after<0?[before]:[before,after]){
        const near=other<0?trace[0]:draft[other];
        const endpoint=(other+1)*samplesPerPeriod;
        for(let i=Math.min(position,endpoint)+1;i<Math.max(position,endpoint);i++){
          trace[i]=near+(draft[index]-near)*(i-endpoint)/(position-endpoint);
          if(i%samplesPerPeriod===0)draft[i/samplesPerPeriod-1]=trace[i]=quantize(trace[i]);
        }
      }
      update(position);
      onChange();
      if(index<draft.length-1){year.selectedIndex=index+1;syncEditor();input.focus()}
    }

    // Recupera un trazo ya enviado (un valor por periodo), con tramos rectos entre los puntos.
    function load(values){
      draft=values.slice();
      draft.forEach((value,period)=>{
        const from=period?draft[period-1]:trace[0];
        for(let k=1;k<=samplesPerPeriod;k++)trace[period*samplesPerPeriod+k]=from+(value-from)*k/samplesPerPeriod;
      });
    }

    function clear(){
      draft.fill(null);
      trace.fill(null,1);
      syncEditor();
      update();
      onChange();
    }

    // Recupera un trazo a medias guardado tal cual (las muestras de `trace`); false si no es de esta gráfica.
    function restore(samples){
      if(!Array.isArray(samples)||samples.length!==trace.length||samples[0]!==trace[0]||!samples.every(value=>value===null||Number.isFinite(value)))return false;
      trace=samples.slice();
      draft=draft.map((_,i)=>trace[(i+1)*samplesPerPeriod]);
      return true;
    }

    // Completa en horizontal lo que falte, desde el último valor trazado.
    function fill(){
      let last=trace[0];
      for(let i=1;i<trace.length;i++){if(trace[i]===null)trace[i]=last;else last=trace[i]}
      draft=draft.map((_,i)=>trace[(i+1)*samplesPerPeriod]);
    }

    // Se agotó el tiempo: suelta el dedo y, si hay trazo, lo completa en horizontal desde donde se dejó.
    // Devuelve true si queda un trazo completo que enviar.
    function finish(){
      if(stroke){const id=stroke.id;stroke=null;try{element('.trends-plot')?.releasePointerCapture(id)}catch{}}
      if(!trace.some((value,i)=>i>0&&value!==null))return false;
      fill();
      return true;
    }

    // Al revelar, la gráfica cede el sitio de las etiquetas: encoge desde el ancho del dibujo en vez de saltar.
    function settle(graph,duration){
      const {left,right,drawn}=box,k=(drawn-left)/(right-left),timing={duration,easing:'ease-out'};
      for(const node of graph.querySelectorAll('.trends-zone,.trends-guide,.trends-grid,.trends-cut,.trends-history,.trends-peer-traces polyline,:scope>.trends-result-halo,.trends-guess'))
        node.animate([{transform:`translateX(${left*(1-k)}px) scaleX(${k})`},{transform:'translateX(0px) scaleX(1)'}],timing);
      // Los textos y el punto solo se desplazan: estirarlos los deformaría.
      for(const node of graph.querySelectorAll('.trends-date-tick,.trends-axis-title,.trends-pin')){
        const at=Number(node.getAttribute('x')??node.getAttribute('cx'));
        node.animate([{transform:`translateX(${(at-left)*(k-1)}px)`},{transform:'translateX(0px)'}],timing);
      }
      graph.querySelector('.trends-end-labels').animate([{opacity:0},{opacity:0,offset:.6},{opacity:1}],timing);
    }

    function sweep(graph,kind,duration){
      const mask=graph.querySelector(`#trends-clip-${kind} rect`),delay=kind==='real'?260:0;
      if(delay)settle(graph,delay);
      return mask.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
        {duration,delay,easing:'ease-in-out',fill:'backwards'}).finished.catch(()=>{});
    }

    return {start,heading,chartMarkup,controlsInner,plot,bind,update,refresh,syncEditor,storePoint,load,restore,clear,finish,sweep,labelEnds,line,
      get chart(){return chart},get draft(){return draft},get trace(){return trace},
      complete:()=>!!draft&&draft.every(value=>value!==null)};
  }

  window.TrendsBoard={conUnidad,create,dateLabel,unitOfTime,timeLabel,times,fmt,fmtValue,samplesPerPeriod};
})();
