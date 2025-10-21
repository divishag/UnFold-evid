// --- Main JavaScript Code for Mind Map Application (Without Firebase) ---

import { ALL_CASES } from './data.js';
import { renderHomePage, renderMindMapEditor, drawCanvasElements } from './ui.js';
import { initializeFirebase } from './firebase.js'; // Still need this import

// --- GLOBAL STATE ---
let mindMap = { nodes: [], links: [] };
let currentCase = null;
let userId = null; // Optional: for auth, implement your own
let unsubscribeMindMap = null; // Not used here, but kept for structure

// --- INTERACTION STATE ---
let selectedNodeId = null;
let draggingNodeId = null;
let dragOffset = { x: 0, y: 0 };
let isDoubleClickDrag = false;
let clickTimer = null;
let hasDragged = false;

// --- TIMELINE STATE ---
let timelineStartYear = 1985;
let timelineEndYear = 1990;
let timelineHeight = 600; // Canvas height for timeline calculations

// --- APPLICATION FLOW ---

function showHomePage() {
    console.log("showHomePage called");
    if (unsubscribeMindMap) {
        unsubscribeMindMap(); // Remove Firebase listener if used; here do nothing
        unsubscribeMindMap = null;
    }
    currentCase = null;
    console.log("About to call renderHomePage");
    renderHomePage(ALL_CASES, userId, startMindMap);
}

async function startMindMap(caseData) {
    currentCase = caseData;

    document.getElementById('main-content').innerHTML = `
        <div class="text-center py-20">
            <div class="spinner"></div>
            <p class="mt-4 text-gray-400">Loading ${caseData.title}...</p>
        </div>
    `;

    await loadAndRenderMindMap(caseData);
}

async function loadAndRenderMindMap(caseData) {
    // Initialize timeline
    initializeTimeline();
    
    // Calculate horizontal center position for the outcome node at the top
    const canvasContainer = document.getElementById('mind-map-canvas');
    const canvasWidth = canvasContainer ? canvasContainer.offsetWidth : 800; // fallback width
    
    const nodeWidth = 180; // min-w-[180px] from CSS
    const centerX = (canvasWidth - nodeWidth) / 2;
    const topY = 50; // Keep it at the top like before
    
    const initialMap = {
        nodes: [{ id: "outcome", text: caseData.headline, x: centerX, y: topY, isFixed: true, type: "outcome" }],
        links: []
    };

    // Replace this with your API call to load data
    const data = await loadMindMapFromServer(caseData.id);

    if (data && data.nodes && data.nodes.length > 0) {
        mindMap = {
            nodes: data.nodes,
            links: data.links
        };
    } else {
        mindMap = initialMap;
        await saveMindMapToServer(caseData.id, mindMap);
    }
    renderMindMapEditor(caseData, mindMap, interactionHandlers);
}

// --- Replace the following API Calls with your server implementation ---
async function loadMindMapFromServer(caseId) {
    // Example placeholder, replace with fetch call
    // return fetch(`/api/mindmaps/${caseId}`).then(res => res.json());
    return null; // default return for now
}

async function saveMindMapToServer(caseId, mindMapData) {
    // Example placeholder, replace with fetch POST call
    // return fetch(`/api/mindmaps/${caseId}`, {
    //      method: 'POST',
    //      headers: { 'Content-Type': 'application/json' },
    //      body: JSON.stringify(mindMapData)
    // });
}

// --- INTERACTION HANDLERS ---
const interactionHandlers = {
    handleDragStart,
    handleNodeClick,
    handleDrop,
    handleDeleteNode
};

// Separate click handler for single clicks (linking)
function handleNodeClickOnly(e, nodeId) {
    e.preventDefault();
    e.stopPropagation();
    console.log('Single click on node:', nodeId);
    handleNodeClick(nodeId);
}

// ===================================
// START: Node Dragging Fixes
// ===================================

function handleDragStart(e, nodeId) {
    console.log('handleDragStart called for node:', nodeId, 'event type:', e.type);
    const nodeElement = document.getElementById(nodeId);
    const canvasContainer = document.getElementById('mind-map-canvas');
    
    if (!nodeElement || !canvasContainer) {
        console.log('Missing elements:', { nodeElement: !!nodeElement, canvasContainer: !!canvasContainer });
        return;
    }
    
    const node = mindMap.nodes.find(n => n.id === nodeId);
    if (!node) {
        console.log('Node not found:', nodeId);
        return;
    }
    
    // Check if this is an outcome node - don't allow dragging
    if (node.type === 'outcome') {
        console.log('Outcome node, not allowing drag');
        return;
    }
    
    // Set draggingNodeId immediately for double-click events
    draggingNodeId = nodeId;
    console.log('Set draggingNodeId to:', draggingNodeId);
    
    const isTouchEvent = e.type.startsWith('touch');
    const clientX = isTouchEvent ? e.touches[0].clientX : e.clientX;
    const clientY = isTouchEvent ? e.touches[0].clientY : e.clientY;

    // Calculate offset relative to the node's current position
    const nodeX = parseFloat(nodeElement.style.left) || 0;
    const nodeY = parseFloat(nodeElement.style.top) || 0;
    const canvasRect = canvasContainer.getBoundingClientRect();

    dragOffset = { 
        x: clientX - canvasRect.left - nodeX, 
        y: clientY - canvasRect.top - nodeY
    };
    
    console.log('Drag offset calculated:', dragOffset);
    
    // Reset drag state
    hasDragged = false;

    document.addEventListener(isTouchEvent ? 'touchmove' : 'mousemove', handleDrag);
    document.addEventListener(isTouchEvent ? 'touchend' : 'mouseup', handleDragEnd);
}

function handleDrag(e) {
    if (!draggingNodeId) {
        console.log('No draggingNodeId set');
        return;
    }
    
    // Check if this is an outcome node - don't allow dragging
    const draggingNode = mindMap.nodes.find(n => n.id === draggingNodeId);
    if (draggingNode && draggingNode.type === 'outcome') {
        console.log('Outcome node, not allowing drag');
        return; // Don't allow dragging outcome nodes
    }
    
    // Prevent default touch behavior (e.g., scrolling)
    e.preventDefault();
    
    // Set drag flag
    hasDragged = true;
    
    console.log('Dragging node:', draggingNodeId, 'dragOffset:', dragOffset);
    
    // Hide only the dotted line of the node being dragged
    const svg = document.getElementById('svg-links');
    if (svg) {
        console.log('Looking for dotted line for node:', draggingNodeId);
        // Find the dotted line for the dragging node using data attribute
        const dottedLine = svg.querySelector(`line[data-node-id="${draggingNodeId}"]`);
        console.log('Found dotted line:', dottedLine);
        if (dottedLine) {
            dottedLine.style.display = 'none';
            console.log('Hidden dotted line for node:', draggingNodeId);
        } else {
            console.log('No dotted line found for node:', draggingNodeId);
            // Let's see what dotted lines exist
            const allDottedLines = svg.querySelectorAll('line[stroke-dasharray]');
            console.log('All dotted lines found:', allDottedLines.length);
            allDottedLines.forEach((line, index) => {
                console.log(`Dotted line ${index}:`, line.getAttribute('data-node-id'));
            });
        }
    } 
    
    const canvasContainer = document.getElementById('mind-map-canvas');
    if (!canvasContainer) return;

    const isTouchEvent = e.type.startsWith('touch');
    const clientX = isTouchEvent ? e.touches[0].clientX : e.clientX;
    const clientY = isTouchEvent ? e.touches[0].clientY : e.clientY;

    const canvasRect = canvasContainer.getBoundingClientRect();
    
    // Calculate new position using client coords, canvas container position, and initial drag offset
    let newX = clientX - canvasRect.left - dragOffset.x;
    let newY = clientY - canvasRect.top - dragOffset.y;

    const node = mindMap.nodes.find(n => n.id === draggingNodeId);
    if (node) {
        // Get canvas container dimensions
        const canvasWidth = canvasContainer.offsetWidth;
        const canvasHeight = canvasContainer.offsetHeight;
        
        // Get node dimensions (approximate)
        const nodeWidth = 180; // min-w-[180px] from CSS
        const nodeHeight = 60; // approximate height
        
        // Enforce bounds to keep nodes within canvas
        const maxX = Math.max(0, canvasWidth - nodeWidth);
        const maxY = Math.max(0, canvasHeight - nodeHeight);
        
        node.x = Math.max(0, Math.min(maxX, newX));
        node.y = Math.max(0, Math.min(maxY, newY));
        
        const nodeElement = document.getElementById(draggingNodeId);
        if (nodeElement) {
            // Apply new position directly to the DOM element for smooth movement
            nodeElement.style.left = `${node.x}px`;
            nodeElement.style.top = `${node.y}px`;
            nodeElement.style.transition = 'none'; // Disable CSS transitions for smooth dragging
            
            // Don't redraw canvas elements while dragging to keep dotted line hidden
            // drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);
        }
    }
}

function handleDragEnd() {
    if (!draggingNodeId) return;
    
    // Clear the click timer
    if (clickTimer) {
        clearTimeout(clickTimer);
        clickTimer = null;
    }
    
    // Find the closest year line to snap to
    const node = mindMap.nodes.find(n => n.id === draggingNodeId);
    if (node && node.type !== 'outcome') {
        // Get the current mouse position to find closest year
        const canvasContainer = document.getElementById('mind-map-canvas');
        if (canvasContainer) {
            const rect = canvasContainer.getBoundingClientRect();
            const mouseY = event.clientY || event.changedTouches[0].clientY;
            const closestYear = findClosestYearLine(mouseY);
            
            if (closestYear) {
                console.log('Snapping node to year:', closestYear);
                // Update the node's year and position
                const timelineY = getTimelinePosition(closestYear);
                const nodeHeight = 60; // approximate height
                const halfHeight = nodeHeight / 2;
                
                node.y = timelineY - halfHeight;
                node.year = closestYear;
                
                // Update the node text to include the new year
                if (!node.text.includes('(') || !node.text.match(/\(\d{4}\)/)) {
                    node.text = `${node.text} (${closestYear})`;
                } else {
                    node.text = node.text.replace(/\(\d{4}\)/, `(${closestYear})`);
                }
                
                console.log('Node snapped to year:', closestYear, 'at Y:', node.y);
            }
        }
    }
    
    // Remove the event listeners for smooth finish
    document.removeEventListener('mousemove', handleDrag);
    document.removeEventListener('mouseup', handleDragEnd);
    document.removeEventListener('touchmove', handleDrag);
    document.removeEventListener('touchend', handleDragEnd);
    
    // Remove the dragging class and restore transitions
    const nodeElement = document.getElementById(draggingNodeId);
    if(nodeElement) {
        nodeElement.classList.remove('is-dragging');
        nodeElement.style.transition = ''; // Restore CSS transitions
    }
    
    draggingNodeId = null;

    // Show the dotted line for the dragged node again
    const svg = document.getElementById('svg-links');
    if (svg) {
        const dottedLine = svg.querySelector(`line[data-node-id="${draggingNodeId}"]`);
        if (dottedLine) {
            dottedLine.style.display = 'block';
            console.log('Shown dotted line for node:', draggingNodeId);
        }
    }
    
    // Update timeline highlighting
    updateTimelineHighlighting();
    
    // Redraw canvas to update dotted lines
    drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);

    // Save data to backend
    saveMindMapToServer(currentCase.id, mindMap);
}

// ===================================
// END: Node Dragging Fixes
// ===================================


function handleNodeClick(nodeId) {
    console.log('handleNodeClick called for node:', nodeId, 'draggingNodeId:', draggingNodeId);
    if (draggingNodeId) {
        console.log('Dragging in progress, ignoring click');
        return;
    }
    
    const node = mindMap.nodes.find(n => n.id === nodeId);
    if (!node) {
        console.log('Node not found:', nodeId);
        return;
    }
    
    // Handle outcome nodes (root node) - allow selection and linking
    if (node.type === 'outcome') {
        if (selectedNodeId === nodeId) {
            console.log('Deselecting outcome node:', nodeId);
            selectedNodeId = null;
        } else if (selectedNodeId) {
            console.log('Creating link between outcome node:', nodeId, 'and:', selectedNodeId);
            const linkExists = mindMap.links.some(l => 
                (l.source === selectedNodeId && l.target === nodeId) ||
                (l.source === nodeId && l.target === selectedNodeId)
            );
            if (!linkExists) {
                mindMap.links.push({ id: `l-${Date.now()}`, source: selectedNodeId, target: nodeId });
                console.log('Link created with outcome node, total links:', mindMap.links.length);
                saveMindMapToServer(currentCase.id, mindMap);
            } else {
                console.log('Link already exists');
            }
            selectedNodeId = null;
        } else {
            console.log('Selecting outcome node:', nodeId);
            selectedNodeId = nodeId;
        }
        drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);
        return;
    }
    
    if (selectedNodeId === nodeId) {
        console.log('Deselecting node:', nodeId);
        selectedNodeId = null;
    } else if (selectedNodeId) {
        console.log('Creating link between:', selectedNodeId, 'and', nodeId);
        const linkExists = mindMap.links.some(l => 
            (l.source === selectedNodeId && l.target === nodeId) ||
            (l.source === nodeId && l.target === selectedNodeId)
        );
        if (!linkExists) {
            mindMap.links.push({ id: `l-${Date.now()}`, source: selectedNodeId, target: nodeId });
            console.log('Link created, total links:', mindMap.links.length);
            saveMindMapToServer(currentCase.id, mindMap);
        } else {
            console.log('Link already exists');
        }
        selectedNodeId = null;
    } else {
        console.log('Selecting node:', nodeId);
        selectedNodeId = nodeId;
    }
    drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);
}

function handleDrop(e) {
    e.preventDefault();
    const evidenceFact = e.dataTransfer.getData("text/plain");
    
    // Get the correct canvas container element
    const canvasContainer = document.getElementById('mind-map-canvas'); 
    
    if (!evidenceFact || !canvasContainer) {
        console.log('Drop failed: evidenceFact =', evidenceFact, 'canvasContainer =', canvasContainer);
        return;
    }

    // Always prompt user for year, regardless of what's in the card text
    console.log('Prompting user for year for evidence:', evidenceFact);
    
    // Extract year from text to use as default suggestion
    const suggestedYear = extractYearFromText(evidenceFact);
    const defaultYear = suggestedYear !== Math.floor((timelineStartYear + timelineEndYear) / 2) ? suggestedYear : timelineStartYear;
    
    const userYear = prompt(`Enter the year for "${evidenceFact}":`, defaultYear);
    let year;
    if (userYear && !isNaN(userYear)) {
        year = parseInt(userYear);
        console.log('User selected year:', year);
    } else {
        year = defaultYear; // Use suggested year as fallback
        console.log('Using default year:', year);
    }
    
    // Use the year from the text, not the closest year to where dropped
    const timelineY = getTimelinePosition(year);
    
    console.log('Using year from text:', year, 'timeline Y:', timelineY);
    
    // Position nodes to the right of the timeline
    const nodeWidth = 180; // min-w-[180px] from CSS
    const nodeHeight = 60; // approximate height
    const halfWidth = nodeWidth / 2;
    const halfHeight = nodeHeight / 2;
    
    let newX = 250; // Position to the right of timeline
    let newY = timelineY - halfHeight; // Center the node on the year line
    
    console.log('Final node position: X=', newX, 'Y=', newY, 'timelineY=', timelineY);
    console.log('Node center will be at Y:', newY + halfHeight, 'should match timelineY:', timelineY);
    
    // Enforce bounds to keep nodes within canvas
    const maxX = Math.max(0, canvasContainer.offsetWidth - nodeWidth);
    const maxY = Math.max(0, canvasContainer.offsetHeight - nodeHeight);
    
    newX = Math.max(0, Math.min(maxX, newX));
    newY = Math.max(0, Math.min(maxY, newY));

    console.log('Adding new node:', evidenceFact, 'at position:', newX, newY, 'for year:', year);

    // Always update the evidence text with the user-selected year
    let updatedText = evidenceFact;
    
    // Remove any existing year in brackets
    updatedText = updatedText.replace(/\s*\(\d{4}\)/, '');
    
    // Add the user-selected year
    updatedText = `${updatedText} (${year})`;
    
    console.log('Final node text:', updatedText, 'year:', year);

    mindMap.nodes.push({
        id: `cause-${Date.now()}`,
        text: updatedText,
        x: newX,
        y: newY,
        type: 'cause',
        year: year
    });
    
    // Redraw timeline to show the new year
    drawTimeline();
    
    // Update timeline highlighting for the new node
    updateTimelineHighlighting();
    
    // Crucial: Redraw the map to show the new node immediately
    drawCanvasElements(mindMap, interactionHandlers, selectedNodeId); 
    
    saveMindMapToServer(currentCase.id, mindMap);
}

function handleDeleteNode(nodeId) {
    const node = mindMap.nodes.find(n => n.id === nodeId);
    if (!node || node.type === 'outcome') return; // Don't delete outcome nodes
    
    // Remove all links connected to this node
    mindMap.links = mindMap.links.filter(link => 
        link.source !== nodeId && link.target !== nodeId
    );
    
    // Remove the node
    mindMap.nodes = mindMap.nodes.filter(n => n.id !== nodeId);
    
    // Clear selection if this node was selected
    if (selectedNodeId === nodeId) {
        selectedNodeId = null;
    }
    
    // Redraw the canvas
    drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);
    
    // Save to server
    saveMindMapToServer(currentCase.id, mindMap);
}



// --- TIMELINE FUNCTIONS ---

function initializeTimeline() {
    console.log('Initializing timeline...');
    
    // Set up timeline controls
    const startYearInput = document.getElementById('start-year');
    const endYearInput = document.getElementById('end-year');
    const updateButton = document.getElementById('update-timeline');
    
    console.log('Timeline elements found:', {
        startYearInput: !!startYearInput,
        endYearInput: !!endYearInput,
        updateButton: !!updateButton
    });
    
    if (startYearInput && endYearInput && updateButton) {
        startYearInput.value = timelineStartYear;
        endYearInput.value = timelineEndYear;
        
        console.log('Adding click listener to update button');
        updateButton.addEventListener('click', updateTimeline);
        
        // Set initial canvas height
        updateCanvasHeight();
    } else {
        console.log('Some timeline elements not found, retrying in 100ms...');
        setTimeout(initializeTimeline, 100);
    }
    
    // Don't draw timeline initially - wait for user to click Update
    // drawTimeline();
}

function updateTimeline() {
    const startYearInput = document.getElementById('start-year');
    const endYearInput = document.getElementById('end-year');
    
    console.log('Update timeline clicked');
    console.log('Start year input:', startYearInput);
    console.log('End year input:', endYearInput);
    
    if (startYearInput && endYearInput) {
        timelineStartYear = parseInt(startYearInput.value);
        timelineEndYear = parseInt(endYearInput.value);
        
        console.log('New timeline range:', timelineStartYear, 'to', timelineEndYear);
        
        // Calculate required canvas height based on timeline range
        updateCanvasHeight();
        
        // Redraw timeline with new years
        drawTimeline();
        
        // Reposition existing nodes based on their years
        repositionNodesOnTimeline();
        
        // Redraw canvas
        drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);
        
        // Save the updated timeline settings
        saveMindMapToServer(currentCase.id, mindMap);
    } else {
        console.log('Timeline inputs not found');
    }
}

function drawTimeline() {
    console.log('Drawing timeline...');
    const timelineYears = document.getElementById('timeline-years');
    if (!timelineYears) {
        console.log('Timeline years element not found');
        return;
    }
    
    console.log('Clearing timeline years');
    timelineYears.innerHTML = '';
    
    const canvas = document.getElementById('mind-map-canvas');
    if (!canvas) {
        console.log('Canvas not found');
        return;
    }
    
    timelineHeight = canvas.offsetHeight - 200; // Leave more margin for root node
    const yearRange = timelineEndYear - timelineStartYear;
    const timelineStartY = 180; // Start timeline much lower below the root node
    const yearSpacing = 80; // Increased spacing between years for better room
    
    // First, collect all years from existing nodes
    const usedYears = new Set();
    mindMap.nodes.forEach(node => {
        if (node.type !== 'outcome') {
            const year = extractYearFromText(node.text);
            if (year >= timelineStartYear && year <= timelineEndYear) {
                usedYears.add(year);
            }
        }
    });
    
    // Show ALL years from start to end - no skipping, but in reverse order (end year at top, start year at bottom)
    console.log('Creating years from', timelineEndYear, 'to', timelineStartYear, '(reversed)');
    for (let year = timelineEndYear; year >= timelineStartYear; year--) {
        const isUsed = usedYears.has(year);
        
        // Calculate position from bottom (start year at bottom, end year at top)
        const yearIndex = timelineEndYear - year;
        const yPosition = timelineStartY + (yearIndex * yearSpacing) - 25; // Move year card further above the ridge
        
        console.log('Creating year element for:', year, 'at position:', yPosition);
        
        const yearElement = document.createElement('div');
        yearElement.className = `absolute text-xs font-semibold px-2 py-1 rounded cursor-pointer hover:bg-gray-700 ${
            isUsed ? 'text-yellow-300 bg-yellow-800' : 'text-blue-300 bg-gray-800'
        }`;
        yearElement.textContent = year;
        yearElement.setAttribute('data-year', year);
        
        yearElement.style.left = '0px';
        yearElement.style.top = `${yPosition}px`;
        
        // Make years clickable to edit
        yearElement.addEventListener('click', () => editYear(year, yearElement));
        
        timelineYears.appendChild(yearElement);
        
        // Add horizontal line for each year (ridge)
        const yearLine = document.createElement('div');
        yearLine.className = `absolute w-4 h-0.5 ${isUsed ? 'bg-yellow-400' : 'bg-blue-400'}`;
        yearLine.style.left = '16px';
        yearLine.style.top = `${timelineStartY + (yearIndex * yearSpacing)}px`; // Ridge at the actual timeline position
        timelineYears.appendChild(yearLine);
    }
    
    console.log('Timeline drawing complete. Total children:', timelineYears.children.length);
}

function updateCanvasHeight() {
    console.log('Updating canvas height for timeline range:', timelineStartYear, 'to', timelineEndYear);
    
    const canvas = document.getElementById('mind-map-canvas');
    if (!canvas) {
        console.log('Canvas not found');
        return;
    }
    
    // Calculate required height based on timeline range
    const yearRange = timelineEndYear - timelineStartYear;
    const timelineStartY = 180; // Start position below root node
    const yearSpacing = 80; // Spacing between years
    const bottomMargin = 100; // Extra space at bottom
    
    // Calculate total required height
    const requiredHeight = timelineStartY + (yearRange * yearSpacing) + bottomMargin;
    
    console.log('Calculated required height:', requiredHeight, 'for', yearRange + 1, 'years');
    
    // Set the canvas height
    canvas.style.height = `${requiredHeight}px`;
    
    // Update the timeline height variable
    timelineHeight = requiredHeight;
    
    console.log('Canvas height updated to:', canvas.style.height);
}

function updateTimelineHighlighting() {
    console.log('Updating timeline highlighting...');
    
    // Get all year elements
    const yearElements = document.querySelectorAll('[data-year]');
    console.log('Found year elements:', yearElements.length);
    
    // Collect all years from existing nodes
    const usedYears = new Set();
    mindMap.nodes.forEach(node => {
        if (node.type !== 'outcome') {
            const year = extractYearFromText(node.text);
            if (year >= timelineStartYear && year <= timelineEndYear) {
                usedYears.add(year);
                console.log('Node year found:', year, 'for node:', node.text);
            }
        }
    });
    
    console.log('Used years:', Array.from(usedYears));
    
    // Update highlighting for each year element
    yearElements.forEach(element => {
        const year = parseInt(element.getAttribute('data-year'));
        const isUsed = usedYears.has(year);
        
        console.log('Updating year element:', year, 'isUsed:', isUsed);
        
        // Update year card styling
        element.className = `absolute text-xs font-semibold px-2 py-1 rounded cursor-pointer hover:bg-gray-700 ${
            isUsed ? 'text-yellow-300 bg-yellow-800' : 'text-blue-300 bg-gray-800'
        }`;
        
        // Update horizontal line styling
        const yearLine = element.nextElementSibling;
        if (yearLine) {
            yearLine.className = `absolute w-4 h-0.5 ${isUsed ? 'bg-yellow-400' : 'bg-blue-400'}`;
        }
    });
}

function editYear(year, element) {
    const newYear = prompt(`Edit year for this position:`, year);
    if (newYear && !isNaN(newYear) && newYear !== year.toString()) {
        const newYearNum = parseInt(newYear);
        
        // Update the year in the timeline
        element.textContent = newYearNum;
        element.setAttribute('data-year', newYearNum);
        
        // Update any nodes that were positioned at this timeline position
        const yPosition = element.style.top;
        mindMap.nodes.forEach(node => {
            if (node.type !== 'outcome' && Math.abs(node.y - parseInt(yPosition)) < 20) {
                // This node was at this timeline position, update its year
                const nodeYear = extractYearFromText(node.text);
                if (nodeYear === year) {
                    // Update the node's text to reflect the new year
                    node.text = node.text.replace(/\(\d{4}\)/, `(${newYearNum})`);
                }
            }
        });
        
        // Redraw the canvas
        drawCanvasElements(mindMap, interactionHandlers, selectedNodeId);
    }
}

function extractYearFromText(text) {
    // Extract year from text like "Gorbachev's Reforms (1985)" or "Mass protests in Leipzig (1989)"
    const yearMatch = text.match(/\((\d{4})\)/);
    if (yearMatch) {
        return parseInt(yearMatch[1]);
    }
    
    // If no year found, return middle of timeline
    return Math.floor((timelineStartYear + timelineEndYear) / 2);
}

function getTimelinePosition(year) {
    const timelineStartY = 180; // Same offset as in drawTimeline
    const yearSpacing = 80; // Same spacing as in drawTimeline
    
    // Calculate position with reversed timeline (end year at top, start year at bottom)
    const yearIndex = timelineEndYear - year;
    const yPosition = timelineStartY + (yearIndex * yearSpacing);
    return yPosition;
}

function findClosestYearLine(mouseY) {
    const canvas = document.getElementById('mind-map-canvas');
    if (!canvas) return null;
    
    const rect = canvas.getBoundingClientRect();
    const relativeY = mouseY - rect.top;
    
    console.log('Finding closest year line for mouse Y:', mouseY, 'relative Y:', relativeY);
    
    // Find the closest year line using the same logic as drawTimeline
    const timelineStartY = 180;
    const yearSpacing = 80;
    
    let closestYear = null;
    let closestDistance = Infinity;
    
    for (let year = timelineEndYear; year >= timelineStartYear; year--) {
        const yearIndex = timelineEndYear - year;
        const yearY = timelineStartY + (yearIndex * yearSpacing);
        const distance = Math.abs(relativeY - yearY);
        
        console.log(`Year ${year}: Y=${yearY}, distance=${distance}`);
        
        if (distance < closestDistance) {
            closestDistance = distance;
            closestYear = year;
        }
    }
    
    console.log('Closest year found:', closestYear, 'with distance:', closestDistance);
    return closestYear;
}

function repositionNodesOnTimeline() {
    mindMap.nodes.forEach(node => {
        if (node.type !== 'outcome') {
            const year = extractYearFromText(node.text);
            node.y = getTimelinePosition(year);
            node.x = 250; // Position nodes to the right of timeline
        }
    });
}

// --- INITIALIZATION ---
function onAuthReady(uid) {
    console.log("onAuthReady called with uid:", uid);
    userId = uid;
    showHomePage();
}

// Start immediately when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  console.log("DOMContentLoaded fired");
  document.getElementById('back-to-home').addEventListener('click', showHomePage);
  console.log("About to call initializeFirebase");
  initializeFirebase(onAuthReady);
});