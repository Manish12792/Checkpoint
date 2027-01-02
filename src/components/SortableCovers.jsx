import {useState} from 'react';
import {
  closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors
} from '@dnd-kit/core';
import {
  arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable
} from '@dnd-kit/sortable';
import {CSS} from '@dnd-kit/utilities';
import {GripVertical, X} from 'lucide-react';
import GamePoster from './GamePoster';
import {protectArtworkSurface} from './artworkProtection';

function SortableCover({game,rank,onRemove}) {
  const {attributes,listeners,setNodeRef,transform,transition,isDragging}=useSortable({id:game.id});
  return <div className="list-cover-card sortable-cover" data-dragging={isDragging}
    ref={setNodeRef} style={{transform:CSS.Transform.toString(transform),transition}}>
    <button type="button" className="cover-grip" {...attributes} {...listeners} onContextMenu={protectArtworkSurface}
      aria-label={'Move '+game.gameName+(rank ? ', rank '+rank : '')}>
      <GamePoster game={game} sizes="125px" className="list-cover-image"/>
      {rank && <b className="list-rank" aria-hidden="true">{rank}</b>}
      <GripVertical size={16} aria-hidden="true"/>
    </button>
    <button type="button" className="cover-remove" aria-label={'Remove '+game.gameName}
      onClick={()=>onRemove(game.id)}><X size={15}/></button>
  </div>;
}

export default function SortableCovers({rows,ranked,onReorder,onRemove}) {
  const sensors=useSensors(
    useSensor(MouseSensor,{activationConstraint:{distance:5}}),
    useSensor(TouchSensor,{activationConstraint:{delay:220,tolerance:7}}),
    useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates})
  );
  const [drag,setDrag]=useState(null);
  const ids=rows.map(row=>row.id);
  function orderFor({active,over}) {
    const from=ids.indexOf(active.id);
    const to=ids.indexOf(over?.id);
    return from<0 || to<0 || from===to ? ids : arrayMove(ids,from,to);
  }
  function drop(event) {
    setDrag(null);
    const order=orderFor(event);
    if (order!==ids) onReorder(order);
  }
  const preview=drag ? orderFor(drag) : ids;
  const ranks=new Map(preview.map((id,index)=>[id,index+1]));
  const columns=Math.min(7,Math.max(4,Math.ceil(Math.sqrt(rows.length*1.5))));
  return <DndContext sensors={sensors} collisionDetection={closestCenter}
    onDragOver={({active,over})=>setDrag({active,over})}
    onDragCancel={()=>setDrag(null)} onDragEnd={drop}>
    <p className="cover-hint">Drag covers to reorder. On touchscreens, hold a cover first.</p>
    <SortableContext items={ids} strategy={rectSortingStrategy}>
      <div className="sortable-covers" style={{'--columns':columns}}>
        {rows.map(row=><SortableCover key={row.id} game={row}
          rank={ranked ? ranks.get(row.id) : undefined} onRemove={onRemove}/>)}
      </div>
    </SortableContext>
  </DndContext>;
}
