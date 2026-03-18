import subprocess
import os
import signal
import sys
import time

def run_backend():
    print("Starting Backend...")
    return subprocess.Popen(
        ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"],
        cwd=os.getcwd(),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True
    )

def run_frontend():
    print("Starting Frontend...")
    return subprocess.Popen(
        ["npm", "run", "dev"],
        cwd=os.path.join(os.getcwd(), "frontend"),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        shell=True  # Required for npm on Windows
    )

def proxy_output(process, prefix):
    for line in iter(process.stdout.readline, ""):
        print(f"[{prefix}] {line.strip()}")

def main():
    backend_proc = None
    frontend_proc = None
    
    try:
        backend_proc = run_backend()
        frontend_proc = run_frontend()
        
        print("\n" + "="*50)
        print("TUBE DOWN IS STARTING!")
        print(f"Backend: http://localhost:8000")
        print(f"Frontend: http://localhost:5173")
        print("="*50 + "\n")
        
        # Keep the script running
        while True:
            if backend_proc.poll() is not None:
                print("Backend process died. Exiting.")
                break
            if frontend_proc.poll() is not None:
                print("Frontend process died. Exiting.")
                break
            time.sleep(1)
            
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        if backend_proc:
            backend_proc.terminate()
        if frontend_proc:
            frontend_proc.terminate()
        print("All processes terminated.")

if __name__ == "__main__":
    main()
