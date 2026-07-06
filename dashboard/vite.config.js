import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import https from 'https'

function gcpTokenPlugin() {
  return {
    name: 'gcp-token-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        // Strip query parameters
        const urlPath = req.url.split('?')[0];
        
        if (urlPath === '/api/gcp-token') {
          try {
            // Resolve key.json from env var, or fall back to project root
            const envKeyPath = process.env.VITE_GCP_KEY_PATH || '';
            const possiblePaths = [
              envKeyPath,
              path.join(process.cwd(), 'key.json'),
              path.join(process.cwd(), '..', 'key.json'),
            ].filter(Boolean);
            
            let keyPath = '';
            for (const p of possiblePaths) {
              if (fs.existsSync(p)) {
                keyPath = p;
                break;
              }
            }
            
            if (!keyPath) {
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ 
                error: 'GCP service account key.json not found. Set VITE_GCP_KEY_PATH in your .env.local file or place key.json in the dashboard root directory.' 
              }));
              return;
            }
            
            const keyFile = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
            const privateKey = keyFile.private_key;
            const clientEmail = keyFile.client_email;
            
            const iat = Math.floor(Date.now() / 1000);
            const exp = iat + 3600;
            
            const header = { alg: 'RS256', typ: 'JWT' };
            const payload = {
              iss: clientEmail,
              scope: 'https://www.googleapis.com/auth/cloud-platform',
              aud: 'https://oauth2.googleapis.com/token',
              exp: exp,
              iat: iat
            };
            
            const base64url = (str) => Buffer.from(str).toString('base64url');
            
            const encodedHeader = base64url(JSON.stringify(header));
            const encodedPayload = base64url(JSON.stringify(payload));
            
            const sign = crypto.createSign('RSA-SHA256');
            sign.update(encodedHeader + '.' + encodedPayload);
            const signature = sign.sign(privateKey, 'base64url');
            
            const assertion = encodedHeader + '.' + encodedPayload + '.' + signature;
            
            // Exchange for token
            const postData = new URLSearchParams({
              grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
              assertion: assertion
            }).toString();
            
            const options = {
              hostname: 'oauth2.googleapis.com',
              path: '/token',
              method: 'POST',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(postData)
              }
            };
            
            const request = https.request(options, (response) => {
              let body = '';
              response.on('data', (chunk) => body += chunk);
              response.on('end', () => {
                res.writeHead(response.statusCode, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
                res.end(body);
              });
            });
            
            request.on('error', (err) => {
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: err.message }));
            });
            
            request.write(postData);
            request.end();
            
          } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: err.message }));
          }
        } else {
          next();
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), gcpTokenPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173
  }
})
