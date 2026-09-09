import { collection, getDocs } from "firebase/firestore";
import { db } from "../../firebaseConfig";


export async function getProjectsMap() {
  const projectsRef = collection(db, "projects");
  const snapshot = await getDocs(projectsRef);

  const map = {};
  snapshot.forEach((doc) => {
    map[doc.id] = doc.data().projectName;
  });

  return map;
}