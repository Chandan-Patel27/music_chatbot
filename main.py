from flask import Flask, jsonify, request
from flask_restful import Resource, Api
from flask_cors import CORS
from groq import Groq

# --- Config ---
groq_api_key = str(input("Enter your Groq API key: ")).strip()
lastfm_api_key = str(input("Enter your Last.fm API key: ")).strip()

client = Groq(api_key=groq_api_key)

# --- Analytics store (in-memory) ---
analytics = {
    "emotions": {},
    "artists": {},
    "songs": {},
}

def detect_emotion(user_message):
    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=[
            {
                "role": "system",
                "content": "You are an emotion detector. Respond with ONLY one word from this list: joy, sadness, anger, fear, surprise, neutral. No explanation, just the single word."
            },
            {"role": "user", "content": user_message}
        ],
        max_tokens=5
    )
    emotion = response.choices[0].message.content.strip().lower()
    valid = ["joy", "sadness", "anger", "fear", "surprise", "neutral"]
    return emotion if emotion in valid else "neutral"


def generate_response(dialog):
    messages = [
        {
            "role": "system",
            "content": (
                "You are a warm, empathetic music-loving chatbot called MoodTunes. "
                "You sense the user's emotions and respond with compassion and personality. "
                "Keep responses concise (2-3 sentences max). "
                "Occasionally reference music, songs, or artists naturally in your replies."
            )
        }
    ]
    for i, msg in enumerate(dialog):
        role = "user" if i % 2 == 0 else "assistant"
        messages.append({"role": role, "content": msg})

    response = client.chat.completions.create(
        model="llama-3.1-8b-instant",
        messages=messages,
        max_tokens=150
    )
    return response.choices[0].message.content.strip()


def update_analytics(emotion, tracks):
    analytics["emotions"][emotion] = analytics["emotions"].get(emotion, 0) + 1
    for track in tracks:
        artist = track.get("artist", "Unknown")
        song = track.get("name", "Unknown")
        analytics["artists"][artist] = analytics["artists"].get(artist, 0) + 1
        analytics["songs"][song] = analytics["songs"].get(song, 0) + 1


app = Flask(__name__)
api = Api(app)
CORS(app)


class ResponseResource(Resource):
    def post(self):
        data = request.get_json()
        dialog = data.get("dialog", [])
        tracks = data.get("tracks", [])

        generated_text = generate_response(dialog)
        user_dialog = dialog[-1]
        emotion = detect_emotion(user_dialog)

        if tracks:
            update_analytics(emotion, tracks)

        return jsonify({
            "generated_response": generated_text,
            "emotion": emotion,
            "api_key": lastfm_api_key
        })


class AnalyticsResource(Resource):
    def get(self):
        top_artists = sorted(analytics["artists"].items(), key=lambda x: x[1], reverse=True)[:5]
        top_songs = sorted(analytics["songs"].items(), key=lambda x: x[1], reverse=True)[:5]
        return jsonify({
            "emotions": analytics["emotions"],
            "top_artists": [{"name": a[0], "count": a[1]} for a in top_artists],
            "top_songs": [{"name": s[0], "count": s[1]} for s in top_songs],
        })


api.add_resource(ResponseResource, "/get_response")
api.add_resource(AnalyticsResource, "/analytics")

if __name__ == "__main__":
    print("\n✅ MoodTunes server running at http://127.0.0.1:5000\n")
    app.run(debug=False)