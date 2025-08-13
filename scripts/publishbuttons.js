// javascript: (function () {
    // const outerIframe = document.getElementById("jqueryModalDialogsFrame");
    // console.log(outerIframe)
  
    // const outerIframeDocument = outerIframe.contentDocument || outerIframe.contentWindow.document;
    
    // const innerIframe = outerIframeDocument.getElementById("scContentIframeId0");
    // console.log(innerIframe)
  
//     const innerIframeDocument =
//       innerIframe.contentDocument || innerIframe.contentWindow.document;
  
//     const toggleCheckboxes = (values) => {
//       const checkboxes = innerIframeDocument.querySelectorAll(
//         '[data-sc-id="CheckBoxListLanguages"] input[type="checkbox"]'
//       );
//       checkboxes.forEach((checkbox) => {
//         const shouldCheck = values.includes(checkbox.value);
//         if (checkbox.checked !== shouldCheck) checkbox.click();
//       });
//     };a
  
//     const createButton = (id, label, values) => {
//       const button = document.createElement("button");
//       button.id = id;
//       button.textContent = label;
//       button.style.marginBottom = "10px";
//       button.onclick = () => toggleCheckboxes(values);
//       return button;
//     };
  
//     const createButtons = () => {
//       const buttons = [
//         {
//           id: "naButton",
//           label: "NA",
//           values: ["en", "en-US", "es-US", "en-CA", "fr-CA", "es-MX"],
//         },
//         {
//           id: "euButton",
//           label: "EU",
//           values: ["en", "nl-NL", "en-IE", "en-GB", "de-DE", "lt-LT", "pl-PL"],
//         },
//       ];
  
//       const container = document.createElement("div");
//       container.id = "allCultureButtons";
//       buttons.forEach(({ id, label, values }) =>
//         container.appendChild(createButton(id, label, values))
//       );
  
//       const headerLanguages = innerIframeDocument.querySelector(
//         '[data-sc-id="HeaderLanguages"]'
//       );
//       if (headerLanguages) {
//         headerLanguages.insertAdjacentElement("beforebegin", container);
//       } else {
//         console.error("HeaderLanguages element not found.");
//       }
//     };
  
//     if (innerIframeDocument.readyState === "complete") {
//       createButtons();
//     } else {
//       innerIframe.contentWindow.addEventListener("load", createButtons);
//     }
//   })();

// Create a mutation observer to watch for additions to the DOM
const observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      // Check if the added nodes include the iframe we're interested in
      mutation.addedNodes.forEach(node => {
        if (node.id === "jqueryModalDialogsFrame") {
          const outerIframe = node;
          console.log("Outer iframe found:", outerIframe);
          const outerIframeDocument = outerIframe.contentDocument || outerIframe.contentWindow.document;
  
          // Start observing the inner iframe inside the outer iframe's document
          startObservingInnerIframe(outerIframeDocument);
  
          // Disconnect the observer after finding the iframe to stop further observation
          observer.disconnect();
        }
      });
    });
  });
  
  // Start observing the entire document for child additions
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
  
  // Function to start observing the inner iframe within the outer iframe
  function startObservingInnerIframe(outerIframeDocument) {
    console.log("Starting inner observation")
    const innerIframeObserver = new MutationObserver(innerMutations => {
      innerMutations.forEach(innerMutation => {
        innerMutation.addedNodes.forEach(innerNode => {
          if (node.id == "scContentIframeId0") {
            console.log('Inner iframe found inside the outer iframe:', innerNode);
  
            // You can now interact with the inner iframe, for example:
            const innerIframeDocument = innerNode.contentDocument || innerNode.contentWindow.document;
            
            // You can also start observing or interacting with the inner iframe's content here if needed
          }
        });
      });
    });
  
    // Observe the outer iframe's document for additions of iframes (inner iframe)
    innerIframeObserver.observe(outerIframeDocument.body, {
      childList: true,
      subtree: true
    });
  }
  