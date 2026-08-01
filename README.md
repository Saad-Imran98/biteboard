# BiteBoard

BiteBoard is an AI-powered meal tracking and nutritional analysis application. It uses a serverless Firebase architecture with a Cloud Functions backend and Firestore database. It leverages external APIs (Edamam and FatSecret) to seamlessly resolve natural language descriptions into accurate nutritional data.

## Environment Variables

You must create a `.env` file in the root directory with the following variables:
```env
SMTP_EMAIL="your_email@gmail.com"
SMTP_PASSWORD="your_app_password"
EDAMAM_APP_ID="your_edamam_app_id"
EDAMAM_APP_KEY="your_edamam_app_key"
FATSECRET_CLIENT_ID="your_fatsecret_client_id"
FATSECRET_CLIENT_SECRET="your_fatsecret_client_secret"
```

## Running the Local Dev Environment

BiteBoard uses the Firebase Local Emulator Suite. This allows you to run the frontend, the backend API functions, and a local instance of Firestore without touching production data.

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the Firebase Emulator:
   ```bash
   npx firebase-tools emulators:start
   ```

3. Seed the local database (optional, but recommended):
   In a separate terminal window, run the seed script to populate your local Firestore emulator with dummy meals.
   ```bash
   node seed-local.js
   ```

4. Access the App:
   Open your browser and navigate to **http://127.0.0.1:5002**

## Deployment to Firebase

Once you are ready to push the application to production:

1. Log into your Firebase account (if not already logged in):
   ```bash
   npx firebase-tools login
   ```

2. Ensure your Firebase project is selected:
   ```bash
   npx firebase-tools use <your-project-id>
   ```

3. Deploy everything (Hosting and Functions, Firestore Rules):
   ```bash
   npx firebase-tools deploy
   ```

**Note on Production Secrets:**
For production deployments on Firebase Functions (v2), it is recommended to set your environment variables using Firebase Secret Manager instead of a `.env` file for enhanced security:
```bash
npx firebase-tools functions:secrets:set EDAMAM_APP_KEY
```
