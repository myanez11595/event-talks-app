document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = refreshBtn.querySelector('.spinner-icon');
    const totalCountEl = document.getElementById('total-count');
    const lastCheckedEl = document.getElementById('last-checked');
    const searchInput = document.getElementById('search-input');
    const filterBtns = document.querySelectorAll('.filter-btn');
    
    const loadingState = document.getElementById('loading-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const emptyState = document.getElementById('empty-state');
    const notesFeed = document.getElementById('notes-feed');
    
    // Tweet Drawer Elements
    const tweetDrawer = document.getElementById('tweet-drawer');
    const closeDrawerBtn = document.getElementById('close-drawer-btn');
    const selectedMeta = document.getElementById('selected-meta');
    const selectedPreviewText = document.getElementById('selected-preview-text');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const tweetShareBtn = document.getElementById('tweet-share-btn');
    
    // State
    let releaseNotes = [];
    let activeCategory = 'all';
    let searchQuery = '';
    let selectedNote = null;
    
    // Initial Load
    fetchNotes(false);
    
    // Event Listeners
    refreshBtn.addEventListener('click', () => fetchNotes(true));
    retryBtn.addEventListener('click', () => fetchNotes(true));
    closeDrawerBtn.addEventListener('click', closeDrawer);
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        filterAndRenderNotes();
    });
    
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeCategory = btn.dataset.category;
            filterAndRenderNotes();
        });
    });
    
    tweetTextarea.addEventListener('input', updateCharCount);
    tweetShareBtn.addEventListener('click', shareOnTwitter);
    
    // Fetch Data from API
    async function fetchNotes(forceRefresh = false) {
        showState('loading');
        if (forceRefresh) {
            refreshIcon.classList.add('loading');
            refreshBtn.disabled = true;
        }
        
        try {
            const response = await fetch(`/api/notes?refresh=${forceRefresh}`);
            const result = await response.json();
            
            if (result.status === 'success' || result.status === 'warning') {
                releaseNotes = result.data;
                totalCountEl.textContent = releaseNotes.length;
                lastCheckedEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                
                if (result.status === 'warning') {
                    console.warn(result.message);
                }
                
                filterAndRenderNotes();
            } else {
                throw new Error(result.message || 'Failed to fetch release notes.');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            errorMessage.textContent = error.message;
            showState('error');
        } finally {
            refreshIcon.classList.remove('loading');
            refreshBtn.disabled = false;
        }
    }
    
    // Show/Hide UI States
    function showState(state) {
        loadingState.classList.add('hidden');
        errorState.classList.add('hidden');
        emptyState.classList.add('hidden');
        notesFeed.classList.add('hidden');
        
        if (state === 'loading') {
            loadingState.classList.remove('hidden');
        } else if (state === 'error') {
            errorState.classList.remove('hidden');
        } else if (state === 'empty') {
            emptyState.classList.remove('hidden');
        } else if (state === 'feed') {
            notesFeed.classList.remove('hidden');
        }
    }
    
    // Filter and Render Notes
    function filterAndRenderNotes() {
        if (!releaseNotes || releaseNotes.length === 0) {
            showState('empty');
            return;
        }
        
        const filtered = releaseNotes.filter(note => {
            const matchesCategory = 
                activeCategory === 'all' || 
                (activeCategory === 'feature' && note.category.toLowerCase() === 'feature') ||
                (activeCategory === 'announcement' && note.category.toLowerCase() === 'announcement') ||
                (activeCategory === 'issue' && (note.category.toLowerCase() === 'issue' || note.category.toLowerCase() === 'deprecation')) ||
                (activeCategory === 'other' && !['feature', 'announcement', 'issue', 'deprecation'].includes(note.category.toLowerCase()));
                
            const matchesSearch = 
                note.date.toLowerCase().includes(searchQuery) ||
                note.category.toLowerCase().includes(searchQuery) ||
                note.content_text.toLowerCase().includes(searchQuery);
                
            return matchesCategory && matchesSearch;
        });
        
        if (filtered.length === 0) {
            showState('empty');
            return;
        }
        
        renderFeed(filtered);
        showState('feed');
    }
    
    // Render the Card Feed
    function renderFeed(notes) {
        notesFeed.innerHTML = '';
        
        notes.forEach((note, index) => {
            const card = document.createElement('div');
            const categoryClass = `category-${note.category.toLowerCase()}`;
            card.className = `note-card ${categoryClass}`;
            
            if (selectedNote && selectedNote.date === note.date && selectedNote.content_text === note.content_text) {
                card.classList.add('selected');
            }
            
            // Generate clean IDs for testing/accessibility
            const cardId = `note-${index}`;
            card.id = cardId;
            
            card.innerHTML = `
                <div class="note-card-header">
                    <span class="note-category-tag">${note.category}</span>
                    <span class="note-date">${note.date}</span>
                </div>
                <div class="note-body">
                    ${note.content_html}
                </div>
                <div class="note-footer">
                    <button class="btn-card-action btn-select-action" id="select-btn-${index}">
                        <i class="fa-regular ${card.classList.contains('selected') ? 'fa-square-check' : 'fa-square'}"></i> Select
                    </button>
                    <button class="btn-card-action btn-card-tweet" id="tweet-btn-${index}">
                        <i class="fa-brands fa-x-twitter"></i> Tweet Update
                    </button>
                </div>
            `;
            
            // Click card to select
            card.addEventListener('click', (e) => {
                // If user clicks a link inside body, let it navigate normally
                if (e.target.tagName === 'A' || e.target.closest('a')) {
                    return;
                }
                toggleSelectNote(note, card);
            });
            
            // Add click events specifically to buttons
            const selectBtn = card.querySelector(`.btn-select-action`);
            selectBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                toggleSelectNote(note, card);
            });
            
            const tweetBtn = card.querySelector(`.btn-card-tweet`);
            tweetBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                selectNoteForTweet(note, card);
            });
            
            notesFeed.appendChild(card);
        });
    }
    
    // Select/Deselect note card
    function toggleSelectNote(note, cardEl) {
        const isCurrentlySelected = cardEl.classList.contains('selected');
        
        // Clear all selected states
        document.querySelectorAll('.note-card').forEach(card => {
            card.classList.remove('selected');
            const selectIcon = card.querySelector('.btn-select-action i');
            if (selectIcon) {
                selectIcon.className = 'fa-regular fa-square';
            }
        });
        
        if (!isCurrentlySelected) {
            cardEl.classList.add('selected');
            const selectIcon = cardEl.querySelector('.btn-select-action i');
            if (selectIcon) {
                selectIcon.className = 'fa-regular fa-square-check';
            }
            selectNoteForTweet(note, cardEl);
        } else {
            closeDrawer();
        }
    }
    
    // Select note and show composer drawer
    function selectNoteForTweet(note, cardEl) {
        selectedNote = note;
        
        // Set card active visual state
        document.querySelectorAll('.note-card').forEach(card => card.classList.remove('selected'));
        cardEl.classList.add('selected');
        
        // Show selection meta in drawer
        selectedMeta.innerHTML = `
            <span>${note.category}</span>
            <span>${note.date}</span>
        `;
        
        // Preview text length limit for presentation in drawer
        const textLimit = 150;
        const bodyPreview = note.content_text.length > textLimit 
            ? note.content_text.substring(0, textLimit) + '...' 
            : note.content_text;
        selectedPreviewText.textContent = bodyPreview;
        
        // Generate Twitter post draft
        generateTweetDraft(note);
        
        // Open Drawer
        tweetDrawer.classList.add('open');
    }
    
    function closeDrawer() {
        selectedNote = null;
        tweetDrawer.classList.remove('open');
        document.querySelectorAll('.note-card').forEach(card => {
            card.classList.remove('selected');
            const selectIcon = card.querySelector('.btn-select-action i');
            if (selectIcon) {
                selectIcon.className = 'fa-regular fa-square';
            }
        });
    }
    
    // Pre-compose the tweet draft intelligently (fitting the 280-char limit)
    function generateTweetDraft(note) {
        const hashtag = " #BigQuery #GoogleCloud";
        const link = note.link ? ` ${note.link}` : " https://cloud.google.com/bigquery";
        
        // Header info: "BigQuery (June 15): "
        const header = `BigQuery [${note.category}] (${note.date}): `;
        
        // Characters available for the core text: 280 - header length - link length - hashtag length - buffering
        const reservedLen = header.length + link.length + hashtag.length;
        const availableTextLen = 280 - reservedLen;
        
        // Clean description content
        // Clean title prefixes inside content if they duplicate category
        let coreText = note.content_text;
        const prefix = new RegExp(`^${note.category}:\\s*`, 'i');
        coreText = coreText.replace(prefix, '');
        
        if (coreText.length > availableTextLen) {
            coreText = coreText.substring(0, availableTextLen - 3) + "...";
        }
        
        const fullTweetText = `${header}${coreText}${link}${hashtag}`;
        tweetTextarea.value = fullTweetText;
        updateCharCount();
    }
    
    // Character Counting
    function updateCharCount() {
        const len = tweetTextarea.value.length;
        charCounter.textContent = `${len} / 280`;
        
        if (len > 280) {
            charCounter.classList.add('error');
            tweetShareBtn.disabled = true;
            tweetShareBtn.style.opacity = 0.5;
            tweetShareBtn.style.cursor = 'not-allowed';
        } else {
            charCounter.classList.remove('error');
            tweetShareBtn.disabled = false;
            tweetShareBtn.style.opacity = 1;
            tweetShareBtn.style.cursor = 'pointer';
        }
    }
    
    // Open Twitter intent window
    function shareOnTwitter() {
        const tweetContent = encodeURIComponent(tweetTextarea.value);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${tweetContent}`;
        window.open(twitterUrl, '_blank', 'width=550,height=420');
    }
});
