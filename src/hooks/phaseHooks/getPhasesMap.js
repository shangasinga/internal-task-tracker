import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../firebaseConfig";



export async function getPhasesMap() {
  const phasesRef = collection(db, "projectPhases");
  const snapshot = await getDocs(phasesRef);

  const map = [];
  snapshot.forEach((doc) => {
    map.push({value: doc.id,  label: doc.data().phaseName});
  });

  return map;
}