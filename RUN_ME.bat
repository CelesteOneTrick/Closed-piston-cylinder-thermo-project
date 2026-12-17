@echo off
cd /d "%~dp0"
echo Installing needed packages (first time only, needs internet)...
python -m pip install -r requirements.txt
echo Starting Deep Sea Explorer (Virtual Thermodynamics Laboratory)...
echo Your browser will open. Click the game picture once to turn on sound.
python -m streamlit run app.py
pause
