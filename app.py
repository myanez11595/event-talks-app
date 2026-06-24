import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Cache for the release notes to prevent excessive external requests
cache = {
    "data": None,
    "etag": None,
    "last_modified": None
}

ATOM_NS = "{http://www.w3.org/2005/Atom}"

def clean_html_for_tweet(html_content):
    """Remove HTML tags and clean up whitespace to format a tweet."""
    # Replace link tags with just the text or clean up
    text = re.sub(r'<a href="[^"]+">([^<]+)</a>', r'\1', html_content)
    # Remove all other HTML tags
    text = re.sub(r'<[^>]+>', '', text)
    # Unescape common HTML entities
    text = text.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'")
    # Clean up whitespace
    text = ' '.join(text.split())
    return text

def parse_release_notes_xml(xml_content):
    root = ET.fromstring(xml_content)
    entries = []
    
    for entry_el in root.findall(f"{ATOM_NS}entry"):
        date_str = entry_el.find(f"{ATOM_NS}title").text
        updated_str = entry_el.find(f"{ATOM_NS}updated").text
        
        # Link
        link_el = entry_el.find(f"{ATOM_NS}link[@rel='alternate']")
        if link_el is None:
            link_el = entry_el.find(f"{ATOM_NS}link")
        link_href = link_el.attrib.get("href", "") if link_el is not None else ""
        
        # Content
        content_el = entry_el.find(f"{ATOM_NS}content")
        content_html = content_el.text if content_el is not None else ""
        
        if not content_html:
            continue
            
        # Parse individual updates from the entry's HTML
        # The structure is: <h3>Category</h3><p>Description</p>
        updates = re.findall(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', content_html, re.DOTALL)
        
        if not updates:
            # Fallback if no <h3> is found
            clean_text = clean_html_for_tweet(content_html)
            entries.append({
                "date": date_str,
                "updated": updated_str,
                "category": "Update",
                "content_html": content_html,
                "content_text": clean_text,
                "link": link_href
            })
        else:
            for cat, body in updates:
                cat = cat.strip()
                body = body.strip()
                clean_text = clean_html_for_tweet(body)
                entries.append({
                    "date": date_str,
                    "updated": updated_str,
                    "category": cat,
                    "content_html": body,
                    "content_text": f"{cat}: {clean_text}",
                    "link": link_href
                })
                
    return entries

def fetch_feed():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    req = urllib.request.Request(
        url, 
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        return response.read()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if cache["data"] is not None and not force_refresh:
        return jsonify({"status": "success", "data": cache["data"], "cached": True})
        
    try:
        xml_data = fetch_feed()
        parsed_entries = parse_release_notes_xml(xml_data)
        cache["data"] = parsed_entries
        return jsonify({"status": "success", "data": parsed_entries, "cached": False})
    except Exception as e:
        # If fetch fails but we have cached data, return cache as fallback
        if cache["data"] is not None:
            return jsonify({
                "status": "warning", 
                "message": f"Failed to refresh feed: {str(e)}. Showing cached version.",
                "data": cache["data"], 
                "cached": True
            })
        return jsonify({"status": "error", "message": str(e)}), 500

if __name__ == '__main__':
    # Try running Flask
    app.run(debug=True, host='127.0.0.1', port=5000)
