import { doc, getDoc } from 'firebase/firestore'
import React, { useState, useEffect } from 'react'
import { db } from '../../../../firebaseConfig'

export function GetUserRole({userId}) {
    console.log(userId)
    const [ role, setRole ] = useState(null)
    const [ isLoading, setIsLoading ] = useState(true)
    const [ error, setError ] = useState('')

    useEffect(() => {
        const fetchUserData = async () => {
            try{
                const userDocRef = doc(db, 'users', userId);
                const userDocSnapshot = await getDoc(userDocRef)

                if(!userDocSnapshot.exists()){
                    const userData = userDocSnapshot.data();
                    setRole(userData.role);
                }else{
                    setRole(null)
                }
            } catch(error){
                setRole(null)
                setError(error.message)
                console.log(error)
            } finally{
                setIsLoading(false)
            }
            
        }

        fetchUserData()
    }, [userId])

    return { role, isLoading, error }    
}