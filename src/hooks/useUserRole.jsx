import { doc, getDoc } from 'firebase/firestore'
import React, { useState, useEffect } from 'react'
import { db } from '../../firebaseConfig'

export function useUserRole(userId) {
    const [ userRole, setUserRole ] = useState(null)
    const [ roleDataLoading, setRoleDataLoading ] = useState(true)
    const [ error, setError ] = useState('')

    useEffect(() => {
        if (!userId) {
            setRoleDataLoading(false)
            setUserRole(null)
            return
        }
        const fetchUserRole = async () => {
            try{
                const userDocRef = doc(db, 'users', userId);
                const userDocSnapshot = await getDoc(userDocRef);
                if(userDocSnapshot.exists()){
                    const userData = userDocSnapshot.data()
                    setUserRole(userData.role || null);
                }else{
                    setUserRole(null)
                }
            } catch(error){
                setUserRole(null)
                console.error("Error loading user data", error)
                setError(error)
            }finally{
                setRoleDataLoading(false)
            }
        }
        fetchUserRole()
    }, [userId])
  return {userRole, roleDataLoading, error }
}