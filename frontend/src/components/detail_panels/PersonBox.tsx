import React, { useState, useEffect, useMemo} from 'react';
import type { Human } from "../../entities/Human";
import type { RelatedHuman } from "../../entities/RelatedHuman";
import type { Location } from "../../entities/Location";
import { resolvePersonImage } from "../../utils/personImage";
import './PersonBox.css';

interface PersonBoxProps {
  person: Human;
  setHumanLocations: (locations: Location[]) => void;
  setHumanRelations: (relations: RelatedHuman[]) => void;
  setManualMode: (manual: boolean) => void;
}

interface PersonDetails {
  description: string;
  img_url?: string;
  signature_url?: string;
  occupations: string[];
  movements: string[];
  collections: string[];
  citizenships: string[];
  locations: Location[];
  relations: RelatedHuman[];
  nationality: string;
  gender: string;
}

const PersonBox: React.FC<PersonBoxProps> = ({
    person, setHumanLocations, setHumanRelations, setManualMode,
}) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL;
    const [personDetails, setPersonDetails] = useState<PersonDetails | null>(null);
    const [showMuseums, setShowMuseums] = useState(false);
    const [portraitUrl, setPortraitUrl] = useState<string | null>(null);
    const [isUpdating, setIsUpdating] = useState(false);
    const [updateError, setUpdateError] = useState<string | null>(null);

    const { cv_locations, museums } = useMemo(() => {
        const locations = personDetails?.locations ?? [];
        return {
            cv_locations: locations.filter(location => location.relationship_type_name !== "has_works_in"),
            museums: locations.filter(location => location.relationship_type_name === "has_works_in"),
        };
    }, [personDetails]);

    useEffect(() => {
        if (isUpdating) return;
        let active = true;
        setPortraitUrl(null);

        fetch(`${backendUrl}/person/${person.id}`)
            .then(res => res.json())
            .then((data: PersonDetails) => {
                if (!active) return;
                setPersonDetails(data);
                if (!data.locations?.some(location => location.relationship_type_name === "has_works_in")) {
                    setShowMuseums(false);
                }
                void resolvePersonImage(person.name, data.img_url).then(url => {
                    if (active) setPortraitUrl(url);
                });
            });

        return () => { active = false; };
    }, [backendUrl, person.id, person.name, isUpdating]);

    useEffect(() => {
        setHumanRelations(showMuseums ? [] : personDetails?.relations ?? []);
    }, [showMuseums, personDetails, setHumanRelations]);

    useEffect(() => {
        setManualMode(false);
        setHumanLocations(showMuseums ? museums : cv_locations);
    }, [showMuseums, museums, cv_locations, setManualMode, setHumanLocations]);

    const handleUpdatePersonDetails = async () => {
      if (!person) return;
      setIsUpdating(true);
      setUpdateError(null);

      try {
        // 🔧 endpoint’i backend’ine göre değiştir
        const res = await fetch(
          `${backendUrl}/humans/${person.id}/update`,
          {
                method: "PUT",          
                headers: {
                "Content-Type": "application/json",
                },
            }
        );

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

      } catch (err: any) {
        console.error(" update error:", err);
        setUpdateError("kaydedilirken bir hata oldu.");
      } finally {
        setIsUpdating(false);
      }
    };

    
    return (
    <>
        {personDetails && (
            <div className="detail-box-container">
                <div className="detail-title">
                    <h2>{person.name}</h2>
                    <p> {personDetails.description}<i>({person.id})</i></p>
                </div>
                 

                <div className="person-id-card">
                   
                    <div className="person-portrait">
                    {portraitUrl ? (
                        <img
                        src={portraitUrl}
                        alt={`${person.name} portrait`}
                        className="portrait"
                        />
                    ) : (
                        <p className="image-fallback">IMAGE NOT AVAILABLE</p>
                    )}
                    </div>

                    <div className="person-data">
                        <p>
                            <strong>
                            {personDetails.nationality} - {personDetails.gender}
                            </strong>
                        </p>

                        {personDetails.citizenships && personDetails.citizenships.length > 0 && (
                            <p>
                                <strong>Citizenships:</strong> {personDetails.citizenships.join(", ")}
                            </p>
                        )}

                        <p>
                            <strong>Birth Date:</strong> {person.birth_date}
                        </p>

                        <p>
                            <strong>Death Date:</strong> {person.death_date ?? "—"}
                        </p>

                        {personDetails.signature_url && (
                            <img
                                src={personDetails.signature_url}
                                alt={`${person.name} signature`}
                                className="signature-image"
                            />
                        )}
                    </div>
                </div>
                
                <div className="content-details">
                    {personDetails.occupations && personDetails.occupations.length > 0 && (
                        <p><strong>Occupations:</strong> {personDetails.occupations.join(", ")}</p>
                    )}
                    {personDetails.collections && personDetails.collections.length > 0 && (
                        <p><strong>Collections:</strong> {personDetails.collections.join(", ")}</p>
                    )}
                    {personDetails.movements && personDetails.movements.length > 0 && (
                        <p><strong>Movements:</strong> {personDetails.movements.join(", ")}</p>
                    )}
                </div>
                        
                {museums.length > 0 && (
                    <div className="tab-buttons">
                        <button
                            type="button"
                            className={showMuseums ? "active" : ""}
                            aria-pressed={showMuseums}
                            onClick={() => setShowMuseums(show => !show)}
                        >
                            Museums
                        </button>
                    </div>
                )}

                <div className="admin-tools">
                    <a
                        href={`https://www.wikidata.org/wiki/${person.qid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="qid-link"
                        >
                        {person.qid}
                    </a>

                    <button
                        onClick={handleUpdatePersonDetails}
                        disabled={isUpdating}
                        className="update-button"
                        >
                        {isUpdating ? "..." : "↻"}
                    </button>

                    {updateError && <span className="update-error">!</span>}
                </div>

            </div>
        )}
        
    </> 

    );
    
  

};

export default PersonBox;
