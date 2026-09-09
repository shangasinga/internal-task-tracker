import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../firebaseConfig";


export function useProjectName(projectId) {
  const [name, setName] = useState("");

  useEffect(() => {
    if (!projectId) return;

    const projectRef = doc(db, "projects", projectId);
    const unsub = onSnapshot(projectRef, (snapshot) => {
      if (snapshot.exists()) {
        setName(snapshot.data().projectName);
      }
    });

    return () => unsub();
  }, [projectId]);

  return name;
}