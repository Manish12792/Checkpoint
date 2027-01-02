import {useState} from 'react';
import {EyeOff} from 'lucide-react';

export default function ReviewText({review,className=''}) {
  const [revealed,setRevealed]=useState(null);
  if (!review?.text) return null;
  const hidden=review.spoiler || review.containsSpoilers;
  if (hidden && revealed!==review.text) {
    return <div className="review-warning">
      <EyeOff size={15} aria-hidden="true"/>
      <span>This review contains spoilers</span>
      <button type="button" onClick={()=>setRevealed(review.text)}>Show anyways</button>
    </div>;
  }
  return <p className={'review-copy '+(hidden ? '' : className)}>{review.text}</p>;
}
