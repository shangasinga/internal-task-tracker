import { useEffect, useState } from "react";
import { getProjectsArrayObjectMap } from "./getProjectsArrayObjectMap";

export function useProjectsArrayObjectMap() {
  const [projectsMap, setProjectsMap] = useState([]);

  useEffect(() => {
    async function fetchData() {
      const map = await getProjectsArrayObjectMap();
      setProjectsMap(map);
    }
    fetchData();
  }, []);

  return projectsMap;
}