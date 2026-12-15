
export const fetchedData = async (req, askerId, helperId) => {

    const token = req.headers.authorization;
    let fetchDb = []
    try {
        
        const response = await fetch('http://localhost:3001/users/batch', {
        method: "POST",
        headers: {
            "Authorization": `${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            "ids": [askerId, helperId]
            })
        })
        if (!response.ok)
            throw new Error('Unexpected response from auth servic')
        fetchDb = await response.json();
    } catch (error){
        console.log("B1 user fetch failed, falling back to Unknown user: ", error);
    }

    const UserFallBack = {
        "id": null,
        "username": "Unknown user",
        "avatarUrl": null
    }

    const askerOne = fetchDb.find((data) => {return Number(data.id) === askerId })
	const helperOne = fetchDb.find((data) => {return Number(data.id) === helperId})

    return {profiles:
    { 
        // in case undefined user, we use the Fallback obj as defined
        asker: askerOne || UserFallBack,
        helper: helperOne || UserFallBack
    }};
}

