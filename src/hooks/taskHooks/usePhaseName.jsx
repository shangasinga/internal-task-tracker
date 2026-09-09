import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../../firebaseConfig";


export function usePhaseName(phaseId) {
  const [name, setName] = useState("");

  useEffect(() => {
    if (!phaseId) return;

    const phaseRef = doc(db, "projectPhases", phaseId);
    const unsub = onSnapshot(phaseRef, (snapshot) => {
      if (snapshot.exists()) {
        setName(snapshot.data().phaseName);
      }
    });

    return () => unsub();
  }, [phaseId]);

  return name;
}