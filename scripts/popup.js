document.getElementById("toggleImageLoader").addEventListener("click", toggleImageLoader);
document.getElementById("darkModeActive").addEventListener("click", toggleDarkMode);
document.getElementById("displayRecentSearches").addEventListener("click", toggleRecentSearches);
document.getElementById("changeIndicator").addEventListener("click", toggleChangeIndicator);

function initialLoad() {
    chrome.storage.local.get("settings", (result) => {
        if (result["settings"]) {
            console.log("settings exist")
            if (result["settings"]["imageLoaderActive"] == "active") {
                document.getElementById("toggleImageLoader").checked = true;
            }
            if (result["settings"]["darkModeActive"] == "active") {
                document.getElementById("darkModeActive").checked = true;
            }
            if (result["settings"]["displayRecentSearches"] == "active") {
                document.getElementById("displayRecentSearches").checked = true;
            }
            if (result["settings"]["changeIndicator"] == "active") {
                document.getElementById("changeIndicator").checked = true;
            }
        } else {
            console.log("settings do not exist")
            chrome.storage.local.set({"settings": {"imageLoaderActive" : "inactive"}})
        }
    })
}

function toggleImageLoader() {
    chrome.storage.local.get("settings", (result) => {
        if (result["settings"]["imageLoaderActive"] == "active") {
            result["settings"]["imageLoaderActive"] = "inactive"
            chrome.storage.local.set(result)
        } else {
            result["settings"]["imageLoaderActive"] = "active"
            chrome.storage.local.set(result)
        }
    })
}

function toggleDarkMode() {
    chrome.storage.local.get("settings", (result) => {
        if (result["settings"]["darkModeActive"] == "active") {
            result["settings"]["darkModeActive"] = "inactive"
            chrome.storage.local.set(result)
        } else {
            result["settings"]["darkModeActive"] = "active"
            chrome.storage.local.set(result)
        }
    })
}
function toggleRecentSearches() {
    chrome.storage.local.get("settings", (result) => {
        if (result["settings"]["displayRecentSearches"] == "active") {
            result["settings"]["displayRecentSearches"] = "inactive"
            chrome.storage.local.set(result)
        } else {
            result["settings"]["displayRecentSearches"] = "active"
            chrome.storage.local.set(result)
        }
    })
}
function toggleChangeIndicator() {
    chrome.storage.local.get("settings", (result) => {
        if (result["settings"]["changeIndicator"] == "active") {
            result["settings"]["changeIndicator"] = "inactive"
            chrome.storage.local.set(result)
        } else {
            result["settings"]["changeIndicator"] = "active"
            chrome.storage.local.set(result)
        }
    })
}


initialLoad();