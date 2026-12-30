\# ReLoop – Sustainable Product Marketplace



\## CodeAlpha Internship – Task 1



\### Project Overview



\*\*ReLoop\*\* is a Django-based online marketplace developed to promote sustainable shopping and encourage the reuse of products.



The platform allows users to explore products, create accounts, add products to their wishlist or shopping cart, and place orders. ReLoop aims to make product reuse more accessible through a simple and user-friendly online shopping experience.



\## Live Website



\*\*Visit ReLoop:\*\* https://reloop-si9n.onrender.com



You can access the deployed website using the link above.



\## Project Features



\### 1. User Authentication

\- User registration and account creation.

\- Secure user login and logout.

\- User-specific shopping activities.



\### 2. Product Browsing

\- View available products.

\- Explore product details and images.

\- Browse products across different categories.



\### 3. Wishlist Management

\- Add products to a personal wishlist.

\- View saved products.

\- Manage wishlist items.



\### 4. Shopping Cart

\- Add products to the shopping cart.

\- View and manage cart items.

\- Proceed with the ordering process.



\### 5. Order Management

\- Place product orders.

\- View order information.

\- Manage orders through the website.



\### 6. Delivery Options

\- Select the available delivery method while placing an order.



\### 7. Cloud-Based Image Storage

\- Product images are stored using Cloudinary.

\- Images are accessible through the deployed website.



\## Technologies Used



| Technology | Purpose |

|---|---|

| Python | Backend programming |

| Django | Web application framework |

| HTML | Website structure |

| CSS | Website styling |

| JavaScript | Interactive functionality |

| PostgreSQL | Production database |

| Cloudinary | Product image storage |

| Render | Website deployment and hosting |



\## Project Structure



```text

codealpha\_tasks/

│

├── Task1/

│   ├── config/

│   ├── store/

│   ├── templates/

│   ├── static/

│   ├── manage.py

│   └── requirements.txt

│

├── build.sh

└── README.md

```



\## Running the Project Locally



1\. Clone the repository:



```bash

git clone https://github.com/Kodamsiri16/codealpha\_tasks.git

```



2\. Navigate to the project directory:



```bash

cd codealpha\_tasks/Task1

```



3\. Create and activate a virtual environment:



```bash

python -m venv venv

```



Windows PowerShell:



```powershell

.\\venv\\Scripts\\Activate

```



4\. Install the required packages:



```bash

pip install -r requirements.txt

```



5\. Apply database migrations:



```bash

python manage.py migrate

```



6\. Start the development server:



```bash

python manage.py runserver

```



7\. Open the website in your browser:



```text

http://127.0.0.1:8000/

```



\*Note: Configure the required environment variables and database settings before running the project.\*



\## Deployment



The ReLoop application is deployed using \*\*Render\*\* and uses \*\*Neon PostgreSQL\*\* for its production database and \*\*Cloudinary\*\* for product image storage.



\*\*Live Website:\*\* https://reloop-si9n.onrender.com



\## Source Code



GitHub Repository: https://github.com/Kodamsiri16/codealpha\_tasks



\---



\## Internship



Developed as part of the CodeAlpha Internship Program – Task 1.

