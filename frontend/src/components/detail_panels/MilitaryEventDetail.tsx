import type { MilitaryEvent } from "../../entities/MilitaryEvent";
// import MilitaryEventBox from '../components/MilitaryEventBox';
import './MilitaryEventDetail.css';
import MilitaryEventTreeRadial from "./MilitaryEventTreeRadial";



interface MilitaryEventDetailProps {
  selectedYear: number;
  militaryEvents:MilitaryEvent[];
  // selectedMilitaryEvent: MilitaryEvent;
  setSelectedObject: (obj: any) => void;
  setShowEventDetails: (ch: boolean) => void;
}

const MilitaryEventDetail: React.FC<MilitaryEventDetailProps> = ({
  selectedYear, 
  militaryEvents, 
  // selectedMilitaryEvent
  setShowEventDetails,
  setSelectedObject
}) => {
  return (
    
     <div className="military_event_detail_container">
      
       {/* <div className="military_event_details_box">
         <MilitaryEventBox 
              militaryEvent={selectedMilitaryEvent} 
          />
      </div> */}
      <button
        type="button"
        className="detail-close"
        aria-label="Close military event tree"
        onClick={() => setShowEventDetails(false)}
      >
        ✕
      </button>
      <div className="military_event_tree_box">
         <MilitaryEventTreeRadial
              selectedYear={selectedYear}
              militaryEvents={militaryEvents}
              setSelectedObject = {setSelectedObject}
          />
      </div>
    </div>
  );
};

export default MilitaryEventDetail;
