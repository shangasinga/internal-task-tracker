import { useEffect, useState } from "react";
import { getProjectsMap } from "./getProjectsMap";

export function useProjectsMap() {
  const [projectsMap, setProjectsMap] = useState({});

  useEffect(() => {
    async function fetchData() {
      const map = await getProjectsMap();
      setProjectsMap(map);
    }
    fetchData();
  }, []);

  return projectsMap;
}