// Define a function to process elements with class "text-start" and "text-center"
chrome.storage.local.get("settings", (result) => {
    if (result["settings"]["imageLoaderActive"] === "active") {
        // Call the function initially
        processElements();

        // Set interval to call the function every second
        setInterval(processElements, 3000);
    }
    if (result["settings"]["darkModeActive"] === "active") {
        addDarkModeStyleSheet();
    }
    if (result["settings"]["displayRecentSearches"] === "active") {
        displayRecentSearches();
    }
    if (result["settings"]["changeIndicator"] === "active") {
        showChangeIndicator();
    }
});

searchBox = document.getElementById("input-48");
searchBox.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        if (searchBox.value.length > 0) {
            chrome.storage.local.get("searches", (result) => {
                var searches = result["searches"] ? JSON.parse(result["searches"]) : [];
                if (searches.length >= 10) {
                    // Remove the oldest-inserted element
                    searches.shift();
                }
                // Add the new value
                searches.push(searchBox.value);
                chrome.storage.local.set({ "searches": JSON.stringify(searches) });
            });
        }
    }
});

// Select the file input element
// const fileInput = document.querySelector('input[type="file"]');

// // Add event listener for the change event
// fileInput.addEventListener('change', (event) => {
//     // Get the selected files
//     const files = event.target.files;

//     // If files are selected
//     if (files.length > 0) {
//         // Get the first selected file
//         const file = files[0];
        
//         // Create a FileReader to read the file
//         const reader = new FileReader();
        
//         // When the file is read, create and insert the image
//         reader.onload = function(e) {
//             // Create an image element
//             const img = document.createElement('img');
//             img.src = e.target.result;
//             img.alt = 'Selected image';
//             img.style.maxWidth = '100%'; // Optional: restrict image size
            
//             // Insert the image element into the DOM
//             fileInput.insertAdjacentElement('afterend', img);
//         };
        
//         // Read the file as a Data URL
//         reader.readAsDataURL(file);
//     } else {
//         console.log('No files selected.');
//     }
// });

// window.onload = function() {
//     console.log('Page fully loaded');
    
//     const dropZone = document.getElementsByClassName('v-file-input__text')[0];
// const fileInput = document.querySelector('input[type="file"]');

//     function preventDefaults(e) {
//         e.preventDefault();
//         e.stopPropagation();
//     }

//     function handleFiles(files) {
//         // Display or process the files here
//         console.log(files);

//         // Manually update the file input with the dropped files
//         fileInput.files = files;
//     }

//     dropZone.addEventListener('dragover', (e) => {
//         preventDefaults(e);
//         dropZone.classList.add('hover');
//     });

//     dropZone.addEventListener('dragleave', () => {
//         dropZone.classList.remove('hover');
//     });

//     dropZone.addEventListener('drop', (e) => {
//         preventDefaults(e);
//         dropZone.classList.remove('hover');
//         const files = e.dataTransfer.files;
//         handleFiles(files);
//     });

//     // dropZone.addEventListener('click', () => {
//     //     fileInput.click();
//     // });

//     fileInput.addEventListener('change', () => {
//         const files = fileInput.files;
//         handleFiles(files);
//     });
// };


function showChangeIndicator() {
    // Array to keep track of elements with changed backgrounds
let elementsWithChangedBackgrounds = [];

// Function to add onchange functionality to text input elements
function addOnChangeToTextInputs() {
    // Select all text input elements on the page
    const textInputs = document.querySelectorAll('input[type="text"], textarea, input[type="number"]');

    // Loop through each text input element
    textInputs.forEach(function(input) {
        // Check if input already has onchange event listener
        if (!input.onchange) {
            // Add onchange event listener
            input.addEventListener('input', function() {
                // Change background color to yellow when text changes
                input.style.backgroundColor = '#344a36';
                
                // Add element to the list if it's not already there
                if (!elementsWithChangedBackgrounds.includes(input)) {
                    elementsWithChangedBackgrounds.push(input);
                }
            });
        }
    });
}

// Function to find a button element with specific text content
function findButtonByText(text) {
    const buttons = document.querySelectorAll('button[type="button"]');
    for (let i = 0; i < buttons.length; i++) {
        if (buttons[i].textContent.trim() === text) {
            return buttons[i];
        }
    }
    return null; // Return null if no button with matching text is found
}

// Usage example: Find button with text "Save Changes"
const saveChangesButton = findButtonByText('Save Changes');

if (saveChangesButton) {
    console.log('Button found:', saveChangesButton);

    // Example: Add event listener to the button
    saveChangesButton.addEventListener('click', function() {
        resetBackgrounds();
    });
} else {
    console.log('Button with text "Save Changes" not found.');
}

const resetChangesButton = findButtonByText('Reset Changes');

if (resetChangesButton) {
    console.log('Button found:', resetChangesButton);

    // Example: Add event listener to the button
    resetChangesButton.addEventListener('click', function() {
        resetBackgrounds();
    });
} else {
    console.log('Button with text "Reset Changes" not found.');
}


// Call the function immediately to set up onchange functionality
addOnChangeToTextInputs();

// Check every second to ensure text inputs have onchange functionality
setInterval(addOnChangeToTextInputs, 1000);

// Function to reset background color of all elements with changed backgrounds
function resetBackgrounds() {
    elementsWithChangedBackgrounds.forEach(function(element) {
        element.style.backgroundColor = ''; // Reset to default (or any desired color)
    });
    elementsWithChangedBackgrounds = []; // Clear the array
}

// Call the function immediately to set up onchange functionality
addOnChangeToTextInputs();

// Check every second to ensure text inputs have onchange functionality
setInterval(addOnChangeToTextInputs, 1000);

}

var input = document.getElementById("input-48")
input.addEventListener('input', function() {
    input._value = input.value
})


function displayRecentSearches() {
    var divElement = document.querySelector('.v-item-group.theme--light.v-expansion-panels');

    // Create a new div to display the buttons as a vertical list
    var buttonList = document.createElement('div');
    buttonList.style.display = 'flex';
    buttonList.style.flexDirection = 'column';
    buttonList.style.gap = '5px'; // Add some spacing between buttons
    
    recentTitle = document.createElement('h2')
    recentTitle.textContent = "Recent Searches"
    buttonList.appendChild(recentTitle)
    
    chrome.storage.local.get("searches", (result) => {
        var serializedSet = result.searches;
        // Deserialize the string back into a Set object
        var deserializedSet = new Set(JSON.parse(serializedSet));
        deserializedSet = new Set(Array.from(deserializedSet).reverse())
        for (const searchValue of deserializedSet) {
            // Create a button for each searchValue
            var button = document.createElement('p');
            button.textContent = searchValue;
    
            // Append button to the buttonList
            buttonList.appendChild(button);
        }
    });
    
    // Insert the buttonList as a child of the selected div
    divElement.appendChild(buttonList);
    
    
}

function processElements() {
    processElementsWithClass([".text-start", ".text-center"]);
    processRecommendedProducts();
    processUpsellProducts();
}

function processElementsWithClass(classNames) {
    classNames.forEach(className => {
        var elements = document.querySelectorAll(className);
        elements.forEach(element => {
            var existingImage = element.querySelector("img");
            if (!existingImage) {
                var imgSrc = getImageSrc(element);
                if (imgSrc) {
                    createAndAppendImage(element, imgSrc);
                }
            }
        });
    });
}

function getImageSrc(element) {
    var imgSrc = "";
    if (element.tagName.toLowerCase() === "td" && element.classList.contains("text-center")) {
        var innerHTML = element.innerHTML.trim();
        if (innerHTML.startsWith("global/products")) {
            imgSrc = "https://mela-cdn-source-prod.s3.us-west-2.amazonaws.com/" + innerHTML;
        }
    } else {
        var pTags = element.getElementsByTagName("p");
        for (var j = 0; j < pTags.length; j++) {
            var pTag = pTags[j];
            var innerHTML = pTag.innerHTML.trim();
            if (innerHTML.startsWith("global/products")) {
                imgSrc = "https://mela-cdn-source-prod.s3.us-west-2.amazonaws.com/" + innerHTML;
                break;
            }
        }
    }
    return imgSrc;
}

function createAndAppendImage(element, imgSrc) {
    var img = document.createElement("img");
    img.src = imgSrc;
    img.width = 40;
    img.height = 40;
    element.appendChild(img);
}

function processRecommendedProducts() {
    var recommended = document.getElementsByClassName('recommended-products')[1];
    if (recommended) {
        processChildElements(recommended, new Set());
    }
}

function processUpsellProducts() {
    var upsell = document.getElementsByClassName('recommended-products')[2];
    if (upsell) {
        processChildElements(upsell, new Set());
    }
}

function processChildElements(element, processedSet) {
    for (var i = 0; i < element.children.length; i++) {
        var child = element.children[i];
        if (child.innerHTML.length >= 3 && child.innerHTML.length <= 5) {
            if (!processedSet.has(child.innerHTML)) {
                var imgSrc = "https://mela-cdn-source-prod.s3.us-west-2.amazonaws.com/global/products/" + child.innerHTML + "h-01-enus.png";
                createAndAppendImage(child, imgSrc);
                processedSet.add(child.innerHTML);
            }
        }
        processChildElements(child, processedSet);
    }
}

function addDarkModeStyleSheet() {
    let head = document.getElementsByTagName("HEAD")[0];
    let link = document.createElement('link');
    link.rel = "stylesheet";
    link.type = "text/css";
    link.href = chrome.runtime.getURL("style/darkMode.css");
    head.appendChild(link);
}