import { collection, getDocs } from "firebase/firestore";
import { db } from "../../../firebaseConfig";



export async function getProjectsArrayObjectMap() {
  const projectsRef = collection(db, "projects");
  const snapshot = await getDocs(projectsRef);

  const map = [];
  snapshot.forEach((doc) => {
    map.push({value: doc.id,  label: doc.data().projectName});
  });

  return map;
}